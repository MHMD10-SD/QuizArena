"""The AI help during a running quiz. The Anthropic API is never called."""

from datetime import timedelta
from types import SimpleNamespace

import pytest

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.exceptions import ExternalServiceError
from app.domain.exam_help import REFUSALS
from app.models import Quiz, User
from app.schemas.chat import HelpMessageIn
from app.services import chat_service, llm_client
from tests.conftest import register


@pytest.fixture
def llm(monkeypatch):
    """The model's next reply, and what it was sent."""
    fake = SimpleNamespace(reply="La question demande de choisir.", calls=[])

    def generate_reply(system, turns, *, timeout=None):
        fake.calls.append(SimpleNamespace(system=system, turns=list(turns), timeout=timeout))
        if isinstance(fake.reply, Exception):
            raise fake.reply
        return fake.reply

    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")
    monkeypatch.setattr(llm_client, "generate_reply", generate_reply)
    return fake


@pytest.fixture
def running(client, teacher, student, published_quiz) -> dict:
    """A quiz with the AI help allowed, and Alice's attempt in progress."""
    url = f"/api/quizzes/{published_quiz['id']}"
    changed = client.patch(url, headers=teacher, json={"help_enabled": True})
    assert changed.json()["help_enabled"] is True
    session = client.post(f"{url}/attempts", headers=student).json()
    assert session["help_enabled"] is True
    return session


def ask(client, headers, session, message="Que veut dire cette question ?", question=0, **body):
    return client.post(
        f"/api/attempts/{session['attempt_id']}/help",
        headers=headers,
        json={
            "message": message,
            "question_id": session["questions"][question]["question_id"],
            **body,
        },
    )


def result(response) -> tuple[int, str]:
    return response.status_code, response.json()["code"]


def test_the_student_gets_an_explanation(client, student, running, llm):
    thread = ask(client, student, running, question=1).json()
    assert [(m["role"], m["question_position"]) for m in thread["messages"]] == [
        ("user", 2),
        ("assistant", 2),
    ]
    assert thread["messages"][1]["content"] == llm.reply
    assert (thread["remaining_messages"], thread["max_messages"]) == (9, 10)
    assert llm.calls[0].timeout == 20


def test_the_model_never_receives_the_answers(client, student, running, llm):
    ask(client, student, running)
    system = llm.calls[0].system
    assert running["questions"][0]["text"] in system
    assert running["questions"][1]["text"] not in system  # only the question on screen
    assert "choice 0" not in system and "choice 1" not in system
    assert "correct answer:" not in system.lower()


@pytest.mark.parametrize("language", ["fr", "en"])
def test_a_reply_that_reveals_a_choice_is_replaced(client, student, running, llm, language):
    for position in range(4):  # the right one and the three wrong ones: no difference
        llm.reply = f"Bien sûr, c'est choice {position} !"
        thread = ask(client, student, running, "Donne la réponse", language=language).json()
        assert thread["messages"][-1]["content"] == REFUSALS[language]
        assert "Bien sûr" not in str(thread)


# ------------------------------------------------------------------ when it is available


def test_help_is_off_until_the_teacher_allows_it(client, student, published_quiz, llm):
    assert published_quiz["help_enabled"] is False
    url = f"/api/quizzes/{published_quiz['id']}/attempts"
    session = client.post(url, headers=student).json()
    assert session["help_enabled"] is False
    assert result(ask(client, student, session)) == (409, "help_disabled")
    assert llm.calls == []


def test_the_teacher_can_stop_it_during_the_quiz(client, teacher, student, running, llm):
    ask(client, student, running)
    url = f"/api/quizzes/{running['quiz_id']}"
    assert client.patch(url, headers=teacher, json={"help_enabled": False}).status_code == 200
    assert result(ask(client, student, running)) == (409, "help_disabled")


def test_no_help_once_the_attempt_is_over(client, student, running, llm):
    client.post(f"/api/attempts/{running['attempt_id']}/submit", headers=student, json={})
    assert result(ask(client, student, running)) == (409, "attempt_finished")
    assert llm.calls == []


def test_no_help_after_the_deadline(client, student, running, llm, monkeypatch):
    monkeypatch.setattr(chat_service, "utcnow", lambda: utcnow() + timedelta(seconds=311))
    assert result(ask(client, student, running)) == (409, "attempt_expired")
    assert llm.calls == []


def test_a_copy_of_the_quiz_keeps_the_setting(client, teacher, running):
    url = f"/api/quizzes/{running['quiz_id']}/duplicate"
    copy = client.post(url, headers=teacher, json={"title": "Copie"}).json()
    assert copy["help_enabled"] is True


def test_the_quiz_says_whether_the_server_has_an_ai(client, teacher, running, monkeypatch):
    url = f"/api/quizzes/{running['quiz_id']}"
    for key, available in ((None, False), ("test-key", True)):
        monkeypatch.setattr(get_settings(), "anthropic_api_key", key)
        assert client.get(url, headers=teacher).json()["ai_available"] is available


# ------------------------------------------------------------------ limits and failures


def test_the_number_of_questions_is_limited(client, student, running, llm, monkeypatch):
    monkeypatch.setattr(get_settings(), "help_max_messages", 2)
    assert ask(client, student, running).status_code == 200
    assert ask(client, student, running).json()["remaining_messages"] == 0
    refused = ask(client, student, running)
    assert result(refused) == (409, "chat_limit_reached")
    assert refused.json()["params"] == {"max": 2}


def test_a_failure_costs_nothing_and_the_quiz_goes_on(client, student, running, llm):
    llm.reply = ExternalServiceError("slow", "llm_timeout")
    assert result(ask(client, student, running)) == (503, "llm_timeout")
    url = f"/api/attempts/{running['attempt_id']}"
    thread = client.get(f"{url}/help", headers=student).json()
    assert (thread["messages"], thread["remaining_messages"]) == ([], 10)
    question = running["questions"][0]
    answer = {"question_id": question["question_id"], "choice_id": question["choices"][0]["id"]}
    assert client.put(f"{url}/answers", headers=student, json=answer).status_code == 204


def test_the_database_is_free_while_the_model_thinks(
    client, running, llm, monkeypatch, session_factory
):
    with session_factory() as db:
        student = db.query(User).filter_by(email="alice@example.com").one()
        seen = []

        def slow(_system, _turns, **_options):
            seen.append(db.in_transaction())
            return "ok"

        monkeypatch.setattr(llm_client, "generate_reply", slow)
        payload = HelpMessageIn(message="?", question_id=running["questions"][0]["question_id"])
        chat_service.send_help_message(db, student, running["attempt_id"], payload)
        assert seen == [False]


def test_too_many_simultaneous_calls_are_refused(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")
    calls = []

    def fail(*_args):
        calls.append(1)
        raise ExternalServiceError("down", "llm_error")

    monkeypatch.setattr(llm_client, "_call", fail)
    for _ in range(llm_client.MAX_PARALLEL_CALLS + 5):  # a failure gives its place back
        with pytest.raises(ExternalServiceError, match="down"):
            llm_client.generate_reply("s", [])
    for _ in range(llm_client.MAX_PARALLEL_CALLS):
        assert llm_client._slots.acquire(blocking=False)
    try:
        with pytest.raises(ExternalServiceError) as error:
            llm_client.generate_reply("s", [])
        assert error.value.code == "llm_busy"
    finally:
        llm_client._slots.release(llm_client.MAX_PARALLEL_CALLS)


def test_a_time_limit_means_a_single_try(monkeypatch):
    options = {}

    class Client:
        def with_options(self, **kwargs):
            options.update(kwargs)
            raise RuntimeError("stop here")

    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")
    monkeypatch.setattr(llm_client, "_client", Client)
    with pytest.raises(RuntimeError):
        llm_client.generate_reply("s", [], timeout=20)
    assert options == {"timeout": 20, "max_retries": 0}


# ------------------------------------------------------------------ privacy


def test_who_can_read_and_ask(client, teacher, student, other_student, running, llm):
    ask(client, student, running, "Ma question")
    url = f"/api/attempts/{running['attempt_id']}/help"
    assert client.get(url, headers=teacher).json()["messages"][0]["content"] == "Ma question"
    colleague = register(client, "prof2@example.com", "teacher", "Collègue")
    for stranger in (other_student, colleague):
        assert result(client.get(url, headers=stranger)) == (403, "not_attempt_owner")
    assert result(ask(client, other_student, running)) == (403, "not_attempt_owner")
    assert result(ask(client, teacher, running)) == (403, "student_only")
    assert client.get(url).status_code == 401


def test_the_question_must_belong_to_the_attempt(client, student, running, llm):
    refused = ask(client, student, running, question_id=999_999)
    assert result(refused) == (422, "invalid_question")


def test_help_and_review_are_separate_conversations(client, student, running, llm, session_factory):
    ask(client, student, running, "Pendant le quiz")
    client.post(f"/api/attempts/{running['attempt_id']}/submit", headers=student, json={})
    with session_factory() as db:
        assert db.get(Quiz, running["quiz_id"]).max_attempts == 1  # the review is open
    url = f"/api/attempts/{running['attempt_id']}/chat"
    assert client.get(url, headers=student).json()["messages"] == []
    client.post(url, headers=student, json={"message": "Après le quiz"})
    assert [t.content for t in llm.calls[-1].turns] == ["Après le quiz"]
    thread = client.get(url.replace("/chat", "/help"), headers=student).json()
    assert [m["content"] for m in thread["messages"]][0] == "Pendant le quiz"
    assert len(thread["messages"]) == 2
