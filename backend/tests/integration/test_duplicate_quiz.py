"""Duplicating a quiz: same content, independent copy, no attempts."""

from tests.conftest import register


def duplicate(client, headers, quiz_id, title="Quiz de test (copie)"):
    return client.post(f"/api/quizzes/{quiz_id}/duplicate", headers=headers, json={"title": title})


def questions_of(client, teacher, quiz_id):
    return client.get(f"/api/quizzes/{quiz_id}/questions", headers=teacher).json()


def content(questions):
    """What matters to the teacher: everything but the ids and dates."""
    return [
        (
            q["text"],
            q["difficulty"],
            q["explanation"],
            q["source"],
            [(c["position"], c["text"], c["is_correct"]) for c in q["choices"]],
        )
        for q in questions
    ]


def test_copy_has_the_same_settings_and_questions(client, teacher, published_quiz):
    quiz_id = published_quiz["id"]
    settings = {"description": "Révisions", "max_attempts": 3, "easy_count": 1, "hard_count": 1}
    assert client.patch(f"/api/quizzes/{quiz_id}", headers=teacher, json=settings).is_success

    response = duplicate(client, teacher, quiz_id)
    assert response.status_code == 201, response.text
    copy = response.json()
    original = client.get(f"/api/quizzes/{quiz_id}", headers=teacher).json()

    assert copy["id"] != quiz_id
    assert copy["title"] == "Quiz de test (copie)"
    assert copy["is_published"] is False and original["is_published"] is True
    changed = {"id", "title", "is_published", "created_at", "updated_at"}
    assert {k: v for k, v in copy.items() if k not in changed} == {
        k: v for k, v in original.items() if k not in changed
    }

    before, after = questions_of(client, teacher, quiz_id), questions_of(
        client, teacher, copy["id"]
    )
    assert content(after) == content(before) and len(after) == 3
    assert not {q["id"] for q in after} & {q["id"] for q in before}


def test_copy_of_a_locked_quiz_is_editable_and_independent(
    client, teacher, student, published_quiz
):
    quiz_id = published_quiz["id"]
    assert client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student).status_code == 201
    locked = client.patch(
        f"/api/quizzes/{quiz_id}", headers=teacher, json={"duration_seconds": 600}
    )
    assert locked.status_code == 409

    copy = duplicate(client, teacher, quiz_id).json()
    assert copy["has_attempts"] is False
    stats = client.get(f"/api/quizzes/{copy['id']}/stats", headers=teacher).json()
    assert stats["total_attempts"] == 0

    edited = client.patch(
        f"/api/quizzes/{copy['id']}",
        headers=teacher,
        json={"duration_seconds": 600, "is_published": True},
    )
    assert edited.status_code == 200, edited.text
    # The student used their only attempt on the original, but can take the copy.
    assert client.post(f"/api/quizzes/{copy['id']}/attempts", headers=student).status_code == 201

    # Deleting the copy leaves the original untouched.
    assert client.delete(f"/api/quizzes/{copy['id']}", headers=teacher).status_code == 204
    original = client.get(f"/api/quizzes/{quiz_id}", headers=teacher).json()
    assert (original["question_count"], original["duration_seconds"]) == (3, 300)


def test_an_empty_draft_can_be_copied(client, teacher):
    quiz = client.post(
        "/api/quizzes", headers=teacher, json={"title": "Vide", "duration_seconds": 60}
    ).json()
    assert duplicate(client, teacher, quiz["id"], "Vide 2").json()["question_count"] == 0


def test_only_the_owner_can_duplicate(client, teacher, student, published_quiz):
    quiz_id = published_quiz["id"]
    colleague = register(client, "prof2@example.com", "teacher", "Prof Deux")
    assert duplicate(client, {}, quiz_id).status_code == 401
    assert duplicate(client, student, quiz_id).status_code == 403
    refused = duplicate(client, colleague, quiz_id)
    assert refused.status_code == 403 and refused.json()["code"] == "not_quiz_owner"
    assert duplicate(client, teacher, 9999).status_code == 404
    assert len(client.get("/api/quizzes", headers=teacher).json()) == 1


def test_the_title_is_validated(client, teacher, published_quiz):
    for title in ("", "  a ", "x" * 201):
        assert duplicate(client, teacher, published_quiz["id"], title).status_code == 422
