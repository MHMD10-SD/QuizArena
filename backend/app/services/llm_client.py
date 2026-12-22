"""Thin wrapper around the Anthropic SDK (Claude) for the AI tutor.

Every API failure becomes a clean AppError with a stable code, so the frontend can show
a translated message and the app never crashes when the LLM is slow, down or not set up.

The SDK is imported only when the tutor is actually used: it is the heaviest dependency
(about 2.5 s to import), and the server starts on every wake-up of Render's free plan.
"""

import logging
from collections.abc import Sequence
from functools import lru_cache
from typing import TYPE_CHECKING

from app.core.config import get_settings
from app.core.exceptions import ExternalServiceError, UnprocessableError
from app.domain.tutor import Turn

if TYPE_CHECKING:
    import anthropic

logger = logging.getLogger("quizarena.llm")


@lru_cache
def _client() -> "anthropic.Anthropic":
    import anthropic  # noqa: PLC0415 - deferred, see the module docstring

    settings = get_settings()
    return anthropic.Anthropic(
        api_key=settings.anthropic_api_key,
        timeout=settings.llm_timeout_seconds,
        max_retries=2,
    )


def generate_reply(system: str, turns: Sequence[Turn]) -> str:
    """Ask Claude for the next tutor message. `turns` must start with a user turn."""
    settings = get_settings()
    if not settings.llm_enabled:
        raise ExternalServiceError(
            "L'assistant IA n'est pas configuré sur ce serveur (clé API manquante).",
            "llm_not_configured",
        )

    import anthropic  # noqa: PLC0415 - deferred, see the module docstring

    try:
        # Streaming + get_final_message() protects against HTTP timeouts on long answers.
        with _client().messages.stream(
            model=settings.llm_model,
            max_tokens=settings.llm_max_tokens,
            system=system,
            messages=[{"role": turn.role, "content": turn.content} for turn in turns],
            output_config={"effort": settings.llm_effort},
            cache_control={"type": "ephemeral"},  # the system prompt repeats on every turn
        ) as stream:
            message = stream.get_final_message()
    except anthropic.APITimeoutError as exc:
        raise ExternalServiceError(
            "L'assistant IA met trop de temps à répondre. Réessayez.", "llm_timeout"
        ) from exc
    except anthropic.APIConnectionError as exc:
        raise ExternalServiceError(
            "L'assistant IA est injoignable pour le moment.", "llm_unreachable"
        ) from exc
    except anthropic.RateLimitError as exc:
        raise ExternalServiceError(
            "L'assistant IA est très sollicité : réessayez dans un instant.", "llm_busy"
        ) from exc
    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as exc:
        logger.error("Anthropic API key rejected: %s", exc)
        raise ExternalServiceError(
            "L'assistant IA n'est pas correctement configuré sur ce serveur.", "llm_not_configured"
        ) from exc
    except anthropic.APIStatusError as exc:
        logger.error("Anthropic API error %s: %s", exc.status_code, exc)
        raise ExternalServiceError(
            "L'assistant IA a rencontré une erreur. Réessayez.", "llm_error"
        ) from exc

    if message.stop_reason == "refusal":
        raise UnprocessableError(
            "L'assistant IA ne peut pas répondre à ce message. Reformulez votre question.",
            "chat_refused",
        )
    text = "".join(block.text for block in message.content if block.type == "text").strip()
    if not text:
        raise ExternalServiceError("L'assistant IA n'a renvoyé aucune réponse.", "llm_error")
    return text
