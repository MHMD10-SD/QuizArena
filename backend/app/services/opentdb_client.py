"""Client for the free Open Trivia DB API (https://opentdb.com), no key required.

Resilience: short timeout, every network/format failure becomes a clean 503 for the client,
the HTML entities sent by the API are decoded, and the rows then go through the same
validation as CSV/JSON imports.
"""

import html
import random

import httpx

from app.core.config import get_settings
from app.core.exceptions import ExternalServiceError, UnprocessableError
from app.models import Difficulty

# Technical categories offered to teachers (id -> label).
CATEGORIES: dict[int, str] = {
    18: "Informatique (Science: Computers)",
    19: "Mathématiques (Science: Mathematics)",
    30: "Gadgets & technologie (Science: Gadgets)",
    17: "Sciences & nature (Science & Nature)",
    9: "Culture générale (General Knowledge)",
}

_rng = random.SystemRandom()


def fetch_questions(
    amount: int,
    category: int | None,
    difficulty: Difficulty | None,
    *,
    transport: httpx.BaseTransport | None = None,
) -> list[dict]:
    """Return rows {"question", "choices", "correct_index", "difficulty"} ready for validation."""
    if category is not None and category not in CATEGORIES:
        raise UnprocessableError("Catégorie Open Trivia DB non autorisée.", "invalid_category")

    settings = get_settings()
    params: dict[str, str | int] = {"amount": amount, "type": "multiple"}
    if category is not None:
        params["category"] = category
    if difficulty is not None:
        params["difficulty"] = difficulty.value

    try:
        with httpx.Client(timeout=settings.opentdb_timeout_seconds, transport=transport) as client:
            response = client.get(settings.opentdb_base_url, params=params)
    except httpx.TimeoutException as exc:
        raise ExternalServiceError(
            "Open Trivia DB ne répond pas (délai dépassé). Réessayez dans quelques instants.",
            "opentdb_timeout",
        ) from exc
    except httpx.HTTPError as exc:
        raise ExternalServiceError(
            "Open Trivia DB est injoignable pour le moment. Réessayez plus tard.",
            "opentdb_unreachable",
        ) from exc

    if response.status_code == 429:
        raise ExternalServiceError(
            "Trop de requêtes vers Open Trivia DB : patientez 5 secondes puis réessayez.",
            "opentdb_rate_limited",
        )
    if response.status_code != 200:
        raise ExternalServiceError(
            f"Open Trivia DB a répondu avec une erreur ({response.status_code}).",
            "opentdb_error",
            {"status": response.status_code},
        )

    try:
        payload = response.json()
    except ValueError as exc:
        raise ExternalServiceError(
            "Réponse illisible d'Open Trivia DB.", "opentdb_bad_response"
        ) from exc

    code = payload.get("response_code") if isinstance(payload, dict) else None
    if code == 1:
        raise UnprocessableError(
            "Open Trivia DB n'a pas assez de questions pour ces critères : réduisez le nombre "
            "ou changez de catégorie / difficulté.",
            "opentdb_no_results",
        )
    if code == 5:
        raise ExternalServiceError(
            "Trop de requêtes vers Open Trivia DB : patientez 5 secondes puis réessayez.",
            "opentdb_rate_limited",
        )
    if code != 0 or not isinstance(payload.get("results"), list):
        raise ExternalServiceError("Réponse inattendue d'Open Trivia DB.", "opentdb_bad_response")

    rows: list[dict] = []
    for result in payload["results"]:
        if not isinstance(result, dict) or result.get("type") != "multiple":
            continue
        correct = html.unescape(str(result.get("correct_answer", "")))
        incorrect = [html.unescape(str(answer)) for answer in result.get("incorrect_answers", [])]
        choices = [*incorrect, correct]
        _rng.shuffle(choices)
        rows.append(
            {
                "question": html.unescape(str(result.get("question", ""))),
                "choices": choices,
                "correct_index": choices.index(correct),
                "difficulty": result.get("difficulty", ""),
            }
        )
    return rows
