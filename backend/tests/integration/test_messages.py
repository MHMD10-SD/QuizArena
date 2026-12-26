"""Private messages between students and teachers."""

from datetime import UTC, datetime, timedelta

import pytest

from app.models import Conversation
from app.repositories import message_repo
from app.services import message_service
from tests.conftest import register, set_role

BASE = "/api/messages"


def my_id(client, headers) -> int:
    return client.get("/api/auth/me", headers=headers).json()["id"]


def send(client, headers, user_id, content="Bonjour", **body):
    return client.post(f"{BASE}/{user_id}", headers=headers, json={"content": content, **body})


def thread(client, headers, user_id, after=0):
    return client.get(f"{BASE}/{user_id}?after={after}", headers=headers)


def unread(client, headers) -> int:
    return client.get(f"{BASE}/unread", headers=headers).json()["count"]


@pytest.fixture
def ids(client, teacher, student, other_student, published_quiz) -> dict:
    """A teacher with a published quiz, and two students who have not taken it yet."""
    return {
        "teacher": my_id(client, teacher),
        "student": my_id(client, student),
        "other": my_id(client, other_student),
        "quiz": published_quiz["id"],
    }


# ------------------------------------------------------------------ a conversation


def test_a_student_and_a_teacher_discuss(client, teacher, student, ids):
    contacts = client.get(BASE, headers=student).json()
    assert contacts == [
        {
            "user_id": ids["teacher"],
            "name": "Prof Test",
            "role": "teacher",
            "last_message": None,
            "unread": 0,
        }
    ]  # in particular: no email

    first = send(client, student, ids["teacher"], "  La question 2 ?  ", quiz_id=ids["quiz"])
    assert first.status_code == 201, first.text
    assert (first.json()["content"], first.json()["mine"]) == ("La question 2 ?", True)
    assert first.json()["quiz_title"] == "Quiz de test"

    [row] = client.get(BASE, headers=teacher).json()
    assert (row["user_id"], row["name"], row["unread"]) == (ids["student"], "Alice", 1)
    assert (row["last_message"]["content"], row["last_message"]["mine"]) == (
        "La question 2 ?",
        False,
    )

    assert send(client, teacher, ids["student"], "Relisez l'énoncé.").status_code == 201
    messages = thread(client, student, ids["teacher"]).json()["messages"]
    assert [(m["content"], m["mine"]) for m in messages] == [
        ("La question 2 ?", True),
        ("Relisez l'énoncé.", False),
    ]
    newer = thread(client, student, ids["teacher"], after=messages[0]["id"]).json()["messages"]
    assert [m["content"] for m in newer] == ["Relisez l'énoncé."]


def test_unread_messages(client, teacher, student, ids):
    sent = [send(client, student, ids["teacher"], f"m{i}").json()["id"] for i in range(3)]
    assert unread(client, teacher) == 3
    assert unread(client, student) == 0  # one's own messages are never unread

    url = f"{BASE}/{ids['student']}/read"
    assert client.put(url, headers=teacher, json={"last_id": sent[1]}).status_code == 204
    assert unread(client, teacher) == 1
    client.put(url, headers=teacher, json={"last_id": sent[0]})  # never goes backwards
    assert unread(client, teacher) == 1
    client.put(url, headers=teacher, json={"last_id": 10**9})  # nor hides future messages
    assert unread(client, teacher) == 0
    send(client, student, ids["teacher"], "encore")
    assert unread(client, teacher) == 1


def test_latest_conversations_come_first(client, teacher, student, other_student, ids):
    send(client, student, ids["teacher"], "Alice d'abord")
    send(client, other_student, ids["teacher"], "Bob ensuite")
    assert [c["name"] for c in client.get(BASE, headers=teacher).json()] == ["Bob", "Alice"]
    send(client, student, ids["teacher"], "Alice encore")
    assert [c["name"] for c in client.get(BASE, headers=teacher).json()] == ["Alice", "Bob"]


# ------------------------------------------------------------------ who may write to whom


def test_a_teacher_writes_first_only_to_students_who_took_a_quiz(client, teacher, student, ids):
    assert client.get(BASE, headers=teacher).json() == []
    refused = send(client, teacher, ids["student"])
    assert (refused.status_code, refused.json()["code"]) == (404, "contact_not_found")

    client.post(f"/api/quizzes/{ids['quiz']}/attempts", headers=student)
    assert [c["name"] for c in client.get(BASE, headers=teacher).json()] == ["Alice"]
    assert send(client, teacher, ids["student"]).status_code == 201


def test_a_student_cannot_reach_a_teacher_without_a_visible_quiz(client, student, ids):
    hidden = register(client, "prof2@example.com", "teacher", "Prof Discret")
    client.post("/api/quizzes", headers=hidden, json={"title": "Brouillon", "duration_seconds": 60})
    assert send(client, student, my_id(client, hidden)).status_code == 404
    assert [c["name"] for c in client.get(BASE, headers=student).json()] == ["Prof Test"]


def test_strangers_get_the_same_answer_as_unknown_accounts(client, student, other_student, ids):
    admin = register(client, "admin@example.com", "admin", "Admin")
    for user_id in (ids["other"], ids["student"], my_id(client, admin), 999_999):
        for response in (send(client, student, user_id), thread(client, student, user_id)):
            assert (response.status_code, response.json()["code"]) == (404, "contact_not_found")


def test_a_conversation_is_private(client, teacher, student, other_student, ids):
    send(client, student, ids["teacher"], "secret")
    assert thread(client, other_student, ids["teacher"]).json()["messages"] == []
    assert unread(client, other_student) == 0
    colleague = register(client, "prof2@example.com", "teacher", "Collègue")
    assert thread(client, colleague, ids["student"]).status_code == 404


def test_administrators_and_visitors_have_no_messages(client, ids):
    admin = register(client, "admin@example.com", "admin", "Admin")
    for url in (BASE, f"{BASE}/unread", f"{BASE}/{ids['student']}"):
        refused = client.get(url, headers=admin)
        assert (refused.status_code, refused.json()["code"]) == (403, "messages_not_for_admin")
        assert client.get(url).status_code == 401


def test_a_conversation_survives_a_closed_quiz_and_a_role_change(client, teacher, student, ids):
    send(client, student, ids["teacher"], "avant")
    client.patch(f"/api/quizzes/{ids['quiz']}", headers=teacher, json={"is_published": False})
    assert send(client, student, ids["teacher"], "après").status_code == 201
    set_role("alice@example.com", "teacher")
    assert len(thread(client, student, ids["teacher"]).json()["messages"]) == 2
    assert send(client, teacher, ids["student"], "Bienvenue").status_code == 201


# ------------------------------------------------------------------ the quiz it is about


def test_only_a_quiz_shared_by_both_can_be_attached(client, teacher, student, ids):
    colleague = register(client, "prof2@example.com", "teacher", "Collègue")
    body = {"title": "Autre quiz", "duration_seconds": 60}
    foreign = client.post("/api/quizzes", headers=colleague, json=body).json()["id"]
    draft = client.post("/api/quizzes", headers=teacher, json=body).json()["id"]
    for quiz_id in (foreign, draft, 999_999):
        refused = send(client, student, ids["teacher"], quiz_id=quiz_id)
        assert (refused.status_code, refused.json()["code"]) == (404, "quiz_not_found")


def test_messages_outlive_a_deleted_quiz(client, teacher, student, ids):
    send(client, student, ids["teacher"], "Question", quiz_id=ids["quiz"])
    assert client.delete(f"/api/quizzes/{ids['quiz']}", headers=teacher).status_code == 204
    [message] = thread(client, teacher, ids["student"]).json()["messages"]
    assert (message["content"], message["quiz_title"]) == ("Question", None)


# ------------------------------------------------------------------ limits


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"content": "   "},
        {"content": "\x00"},
        {"content": "x" * 2001},
        {"content": "a", "x": 1},
    ],
)
def test_invalid_messages(client, student, ids, body):
    url = f"{BASE}/{ids['teacher']}"
    assert client.post(url, headers=student, json=body).status_code == 422


def test_flooding_is_limited(client, student, ids, monkeypatch):
    now = datetime.now(UTC)
    monkeypatch.setattr(message_service, "utcnow", lambda: now)
    for _ in range(20):
        assert send(client, student, ids["teacher"]).status_code == 201
    refused = send(client, student, ids["teacher"])
    assert (refused.status_code, refused.json()["code"]) == (429, "too_many_messages")
    assert refused.headers["Retry-After"] == "60"
    monkeypatch.setattr(message_service, "utcnow", lambda: now + timedelta(seconds=61))
    assert send(client, student, ids["teacher"]).status_code == 201


def test_two_first_messages_at_once_share_one_conversation(
    client, student, ids, monkeypatch, session_factory
):
    send(client, student, ids["teacher"], "un")
    real, calls = message_repo.find_conversation, []

    def not_there_yet(db, a, b):
        calls.append((a, b))
        return None if len(calls) == 1 else real(db, a, b)

    monkeypatch.setattr(message_repo, "find_conversation", not_there_yet)
    assert send(client, student, ids["teacher"], "deux").status_code == 201
    with session_factory() as db:
        assert db.query(Conversation).count() == 1
