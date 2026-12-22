"""AI tutor chat. The Anthropic API is never called: generate_reply is replaced by a fake."""

from types import SimpleNamespace

import httpx2
import pytest

from app.core.config import get_settings
from app.core.exceptions import ExternalServiceError
from app.services import chat_service, llm_client


@pytest.fixture
def llm(monkeypatch):
    """Pretend an API key is configured and record what would be sent to Claude."""
    calls = []

    def fake_reply(system, turns, **_options):
        calls.append({"system": system, "turns": list(turns)})
        return f"Réponse {len(calls)}"

    settings = get_settings()
    monkeypatch.setattr(settings, "anthropic_api_key", "test-key")
    monkeypatch.setattr(llm_client, "generate_reply", fake_reply)
    return calls


def finish_attempt(client, student, quiz_id) -> int:
    session = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student).json()
    response = client.post(
        f"/api/attempts/{session['attempt_id']}/submit", headers=student, json={}
    )
    assert response.status_code == 200
    return session["attempt_id"]


def test_no_tutor_while_the_quiz_is_running(client, student, published_quiz, llm):
    session = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student).json()
    url = f"/api/attempts/{session['attempt_id']}/chat"
    assert client.get(url, headers=student).json()["code"] == "attempt_in_progress"
    blocked = client.post(url, headers=student, json={"message": "Quelle est la réponse 1 ?"})
    assert blocked.status_code == 409 and blocked.json()["code"] == "attempt_in_progress"
    assert llm == []  # the model was never asked anything


def test_discussion_after_submission(client, student, published_quiz, llm):
    attempt_id = finish_attempt(client, student, published_quiz["id"])
    url = f"/api/attempts/{attempt_id}/chat"

    thread = client.get(url, headers=student).json()
    assert thread["enabled"] is True and thread["messages"] == []
    assert thread["remaining_messages"] == thread["max_messages"] == 30

    first = client.post(
        url, headers=student, json={"message": "Explique la question 1", "language": "en"}
    )
    assert first.status_code == 200, first.text
    second = client.post(url, headers=student, json={"message": "  Et la 2 ?  "}).json()

    assert [(m["role"], m["content"]) for m in second["messages"]] == [
        ("user", "Explique la question 1"),
        ("assistant", "Réponse 1"),
        ("user", "Et la 2 ?"),
        ("assistant", "Réponse 2"),
    ]
    assert second["remaining_messages"] == 28

    # The model sees the graded attempt and the whole conversation so far.
    assert "Quiz: Quiz de test" in llm[0]["system"]
    assert "correct answer" in llm[0]["system"]
    assert "If unclear, reply in English." in llm[0]["system"]
    assert [t.content for t in llm[1]["turns"]] == [
        "Explique la question 1",
        "Réponse 1",
        "Et la 2 ?",
    ]


def test_only_the_student_who_owns_the_attempt_can_chat(
    client, teacher, student, other_student, published_quiz, llm
):
    attempt_id = finish_attempt(client, student, published_quiz["id"])
    url = f"/api/attempts/{attempt_id}/chat"
    assert client.get(url, headers=other_student).status_code == 403
    assert client.post(url, headers=other_student, json={"message": "hi"}).status_code == 403
    assert client.get(url, headers=teacher).status_code == 403  # private to the student
    assert client.get("/api/attempts/999999/chat", headers=student).status_code == 404


def test_message_validation_and_limit(client, student, published_quiz, llm, monkeypatch):
    attempt_id = finish_attempt(client, student, published_quiz["id"])
    url = f"/api/attempts/{attempt_id}/chat"
    assert client.post(url, headers=student, json={"message": "   "}).status_code == 422
    assert client.post(url, headers=student, json={"message": "x" * 2001}).status_code == 422
    assert (
        client.post(url, headers=student, json={"message": "ok", "language": "de"}).status_code
        == 422
    )

    monkeypatch.setattr(get_settings(), "chat_max_user_messages", 1)
    assert client.post(url, headers=student, json={"message": "Q1"}).status_code == 200
    blocked = client.post(url, headers=student, json={"message": "Q2"})
    assert blocked.status_code == 409
    assert blocked.json()["code"] == "chat_limit_reached" and blocked.json()["params"] == {"max": 1}


def test_failed_llm_call_stores_nothing(client, student, published_quiz, llm, monkeypatch):
    attempt_id = finish_attempt(client, student, published_quiz["id"])
    url = f"/api/attempts/{attempt_id}/chat"

    def busy(_system, _turns, **_options):
        raise ExternalServiceError("busy", "llm_busy")

    monkeypatch.setattr(llm_client, "generate_reply", busy)
    response = client.post(url, headers=student, json={"message": "Bonjour"})
    assert response.status_code == 503 and response.json()["code"] == "llm_busy"
    assert client.get(url, headers=student).json()["messages"] == []


def test_without_api_key_the_chat_says_it_is_disabled(client, student, published_quiz, monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_api_key", None)
    attempt_id = finish_attempt(client, student, published_quiz["id"])
    url = f"/api/attempts/{attempt_id}/chat"
    assert client.get(url, headers=student).json()["enabled"] is False
    response = client.post(url, headers=student, json={"message": "Bonjour"})
    assert response.status_code == 503 and response.json()["code"] == "llm_not_configured"


# ------------------------------------------------------------------ llm_client error mapping


class FakeStream:
    def __init__(self, outcome):
        self.outcome = outcome

    def __enter__(self):
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return self

    def __exit__(self, *exc):
        return False

    def get_final_message(self):
        return self.outcome


def fake_client(outcome, seen=None):
    def stream(**kwargs):
        if seen is not None:
            seen.update(kwargs)
        return FakeStream(outcome)

    return SimpleNamespace(messages=SimpleNamespace(stream=stream))


def message(stop_reason="end_turn", *texts):
    return SimpleNamespace(
        stop_reason=stop_reason,
        content=[SimpleNamespace(type="text", text=t) for t in texts],
    )


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")


def test_generate_reply_sends_haiku_request(configured, monkeypatch):
    seen = {}
    monkeypatch.setattr(llm_client, "_client", lambda: fake_client(message("end_turn", "Hi"), seen))
    turns = [chat_service.Turn("user", "Bonjour")]
    assert llm_client.generate_reply("system prompt", turns) == "Hi"
    assert seen["model"] == "claude-haiku-5-5"
    assert seen["system"] == "system prompt"
    assert seen["messages"] == [{"role": "user", "content": "Bonjour"}]
    assert seen["output_config"] == {"effort": "low"}


REQUEST = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")


@pytest.mark.parametrize(
    ("outcome", "code", "status"),
    [
        (message("refusal"), "chat_refused", 422),
        (message("end_turn", "   "), "llm_error", 503),
    ],
)
def test_generate_reply_bad_answers(configured, monkeypatch, outcome, code, status):
    monkeypatch.setattr(llm_client, "_client", lambda: fake_client(outcome))
    with pytest.raises(Exception) as error:
        llm_client.generate_reply("s", [chat_service.Turn("user", "x")])
    assert (error.value.code, error.value.status_code) == (code, status)


def test_generate_reply_network_errors(configured, monkeypatch):
    import anthropic

    for exc, code in [
        (anthropic.APITimeoutError(request=REQUEST), "llm_timeout"),
        (anthropic.APIConnectionError(request=REQUEST), "llm_unreachable"),
    ]:
        monkeypatch.setattr(llm_client, "_client", lambda exc=exc: fake_client(exc))
        with pytest.raises(ExternalServiceError) as error:
            llm_client.generate_reply("s", [chat_service.Turn("user", "x")])
        assert error.value.code == code
