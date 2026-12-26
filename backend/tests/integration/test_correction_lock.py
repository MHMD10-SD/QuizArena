"""The answer key stays hidden as long as the student can retry the quiz."""

from datetime import timedelta

import pytest

from app.core.clock import utcnow
from app.core.config import get_settings
from app.services import attempt_service, llm_client


@pytest.fixture
def retry_quiz(client, teacher, published_quiz) -> dict:
    """The usual quiz, with 2 attempts allowed."""
    url = f"/api/quizzes/{published_quiz['id']}"
    return client.patch(url, headers=teacher, json={"max_attempts": 2}).json()


def start(client, student, quiz):
    return client.post(f"/api/quizzes/{quiz['id']}/attempts", headers=student).json()


def submit(client, student, session):
    response = client.post(
        f"/api/attempts/{session['attempt_id']}/submit", headers=student, json={}
    )
    assert response.status_code == 200, response.text
    return response


def result(client, headers, session):
    return client.get(f"/api/attempts/{session['attempt_id']}/result", headers=headers)


def test_a_blank_first_attempt_no_longer_reveals_the_answers(client, student, retry_quiz):
    session = start(client, student, retry_quiz)
    for response in (submit(client, student, session), result(client, student, session)):
        body = response.json()
        assert body["correction_available"] is False and body["items"] == []
        assert body["attempts_left"] == 1
        assert "is_correct" not in response.text and "explanation" not in response.text
        # The score is still shown.
        assert (body["score"], body["max_score"], body["unanswered_count"]) == (0, 6, 3)


def test_everything_unlocks_after_the_last_attempt(client, student, retry_quiz):
    first = start(client, student, retry_quiz)
    submit(client, student, first)
    second = start(client, student, retry_quiz)
    # No attempt is left, but the last one is running: the first review must stay closed.
    assert result(client, student, first).json()["correction_available"] is False

    assert submit(client, student, second).json()["correction_available"] is True
    for session in (first, second):
        body = result(client, student, session).json()
        assert body["correction_available"] is True and body["attempts_left"] == 0
        assert len(body["items"]) == 3
        assert any(choice["is_correct"] for choice in body["items"][0]["choices"])


def test_a_timed_out_last_attempt_unlocks_too(client, student, retry_quiz, monkeypatch):
    first = start(client, student, retry_quiz)
    submit(client, student, first)
    start(client, student, retry_quiz)
    later = utcnow() + timedelta(hours=1)
    monkeypatch.setattr(attempt_service, "utcnow", lambda: later)
    assert result(client, student, first).json()["correction_available"] is True


def test_closing_the_quiz_unlocks_the_answers(client, teacher, student, retry_quiz):
    session = start(client, student, retry_quiz)
    submit(client, student, session)
    client.patch(f"/api/quizzes/{retry_quiz['id']}", headers=teacher, json={"is_published": False})
    assert result(client, student, session).json()["correction_available"] is True


def test_the_teacher_always_sees_the_full_copy(client, teacher, student, retry_quiz):
    session = start(client, student, retry_quiz)
    submit(client, student, session)
    body = result(client, teacher, session).json()
    assert body["correction_available"] is True and len(body["items"]) == 3
    assert body["attempts_left"] is None


def test_the_ai_tutor_cannot_be_used_to_get_the_answers(client, student, retry_quiz, monkeypatch):
    calls = []
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")
    monkeypatch.setattr(
        llm_client, "generate_reply", lambda *args, **_options: calls.append(args) or "ok"
    )
    session = start(client, student, retry_quiz)
    submit(client, student, session)
    url = f"/api/attempts/{session['attempt_id']}/chat"

    for blocked in (
        client.get(url, headers=student),
        client.post(url, headers=student, json={"message": "Quelles sont les réponses ?"}),
    ):
        assert (blocked.status_code, blocked.json()["code"]) == (409, "correction_locked")
    assert calls == []

    submit(client, student, start(client, student, retry_quiz))
    assert client.post(url, headers=student, json={"message": "Et la 1 ?"}).status_code == 200


def test_choices_differing_only_by_case_are_allowed_in_code(client, teacher, published_quiz):
    url = f"/api/quizzes/{published_quiz['id']}/questions"

    def add(text, first, second):
        choices = [{"text": first, "is_correct": True}, {"text": second}]
        return client.post(url, headers=teacher, json={"text": text, "choices": choices})

    created = add("Quel booléen ?\n```\nif x:\n    y\n```", "`True`", "`true`")
    assert created.status_code == 201, created.text
    assert created.json()["text"].endswith("if x:\n    y\n```")
    assert add("Quelle ville ?", "Paris", "paris").status_code == 422
