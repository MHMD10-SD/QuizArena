"""End-to-end attempt flow: anti-cheat, server-side timing, weighted grading, leaderboard."""

from datetime import timedelta

from app.core.clock import utcnow
from app.services import attempt_service


def correct_choice_ids(client, teacher, quiz_id) -> dict[int, int]:
    questions = client.get(f"/api/quizzes/{quiz_id}/questions", headers=teacher).json()
    return {q["id"]: next(c["id"] for c in q["choices"] if c["is_correct"]) for q in questions}


def wrong_choice_ids(client, teacher, quiz_id) -> dict[int, int]:
    questions = client.get(f"/api/quizzes/{quiz_id}/questions", headers=teacher).json()
    return {q["id"]: next(c["id"] for c in q["choices"] if not c["is_correct"]) for q in questions}


def test_start_attempt_never_leaks_answers(client, student, published_quiz):
    response = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student)
    assert response.status_code == 201
    body = response.json()
    assert len(body["questions"]) == 3
    assert body["remaining_seconds"] in (299, 300)
    assert "is_correct" not in response.text
    assert "explanation" not in response.text

    # Resuming returns the same attempt (200), still without answers.
    again = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student)
    assert again.status_code == 200 and again.json()["attempt_id"] == body["attempt_id"]
    assert "is_correct" not in again.text

    # The correction is not available while the attempt runs.
    result = client.get(f"/api/attempts/{body['attempt_id']}/result", headers=student)
    assert result.status_code == 409 and result.json()["code"] == "attempt_in_progress"


def test_submit_is_graded_on_the_server_with_weighting(client, teacher, student, published_quiz):
    quiz_id = published_quiz["id"]
    session = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student).json()
    correct = correct_choice_ids(client, teacher, quiz_id)
    wrong = wrong_choice_ids(client, teacher, quiz_id)
    q1, q2, q3 = (q["question_id"] for q in session["questions"])

    # Autosave one answer, then submit: q1 correct, q2 wrong, q3 left empty.
    saved = client.put(
        f"/api/attempts/{session['attempt_id']}/answers",
        headers=student,
        json={"question_id": q1, "choice_id": correct[q1]},
    )
    assert saved.status_code == 204
    response = client.post(
        f"/api/attempts/{session['attempt_id']}/submit",
        headers=student,
        json={"answers": [{"question_id": q2, "choice_id": wrong[q2]}]},
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["status"] == "submitted"
    assert result["score"] == 1.5  # +2 - 0.5 + 0
    assert result["max_score"] == 6
    assert (result["correct_count"], result["wrong_count"], result["unanswered_count"]) == (1, 1, 1)
    by_question = {item["question_id"]: item for item in result["items"]}
    assert by_question[q3]["is_correct"] is None
    assert any(c["is_correct"] for c in by_question[q2]["choices"])  # correction now visible

    # A second submission is refused, and max_attempts (1) is reached.
    again = client.post(f"/api/attempts/{session['attempt_id']}/submit", headers=student, json={})
    assert again.status_code == 409 and again.json()["code"] == "attempt_finished"
    new = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student)
    assert new.status_code == 409 and new.json()["code"] == "max_attempts_reached"


def test_late_submission_is_rejected(client, teacher, student, published_quiz, monkeypatch):
    quiz_id = published_quiz["id"]
    session = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student).json()
    correct = correct_choice_ids(client, teacher, quiz_id)
    q1 = session["questions"][0]["question_id"]
    client.put(
        f"/api/attempts/{session['attempt_id']}/answers",
        headers=student,
        json={"question_id": q1, "choice_id": correct[q1]},
    )

    # 300 s quiz + 10 s margin: jump to 311 s after the start.
    late = utcnow() + timedelta(seconds=311)
    monkeypatch.setattr(attempt_service, "utcnow", lambda: late)

    everything_right = [
        {"question_id": q["question_id"], "choice_id": correct[q["question_id"]]}
        for q in session["questions"]
    ]
    response = client.post(
        f"/api/attempts/{session['attempt_id']}/submit",
        headers=student,
        json={"answers": everything_right},
    )
    assert response.status_code == 409 and response.json()["code"] == "attempt_expired"

    # Only the answer autosaved in time counts; the late answers were ignored.
    result = client.get(f"/api/attempts/{session['attempt_id']}/result", headers=student).json()
    assert result["status"] == "expired"
    assert result["score"] == 2 and result["correct_count"] == 1

    # Autosave is refused too once the time is over.
    refused = client.put(
        f"/api/attempts/{session['attempt_id']}/answers",
        headers=student,
        json={"question_id": q1, "choice_id": None},
    )
    assert refused.status_code == 409


def test_submission_within_network_margin_is_accepted(client, student, published_quiz, monkeypatch):
    session = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student).json()
    monkeypatch.setattr(attempt_service, "utcnow", lambda: utcnow() + timedelta(seconds=305))
    response = client.post(
        f"/api/attempts/{session['attempt_id']}/submit", headers=student, json={}
    )
    assert response.status_code == 200 and response.json()["status"] == "submitted"


def test_invalid_answers_are_rejected(client, student, published_quiz):
    session = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student).json()
    url = f"/api/attempts/{session['attempt_id']}/submit"
    q1 = session["questions"][0]
    other_choice = session["questions"][1]["choices"][0]["id"]

    foreign = client.post(
        url,
        headers=student,
        json={"answers": [{"question_id": q1["question_id"], "choice_id": other_choice}]},
    )
    assert foreign.status_code == 422 and foreign.json()["code"] == "invalid_choice"

    unknown = client.post(url, headers=student, json={"answers": [{"question_id": 999999}]})
    assert unknown.status_code == 422

    duplicated = client.post(
        url,
        headers=student,
        json={"answers": [{"question_id": q1["question_id"]}, {"question_id": q1["question_id"]}]},
    )
    assert duplicated.status_code == 422


def test_students_cannot_touch_each_others_attempts(client, student, other_student, published_quiz):
    session = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student).json()
    attempt_id = session["attempt_id"]
    assert (
        client.get(f"/api/attempts/{attempt_id}/session", headers=other_student).status_code == 403
    )
    assert (
        client.post(
            f"/api/attempts/{attempt_id}/submit", headers=other_student, json={}
        ).status_code
        == 403
    )
    client.post(f"/api/attempts/{attempt_id}/submit", headers=student, json={})
    assert (
        client.get(f"/api/attempts/{attempt_id}/result", headers=other_student).status_code == 403
    )


def test_locked_quiz_and_leaderboard_and_stats(
    client, teacher, student, other_student, published_quiz
):
    quiz_id = published_quiz["id"]
    correct = correct_choice_ids(client, teacher, quiz_id)

    for headers, how_many_right in ((student, 1), (other_student, 3)):
        session = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=headers).json()
        answers = [
            {"question_id": q["question_id"], "choice_id": correct[q["question_id"]]}
            for q in session["questions"][:how_many_right]
        ]
        r = client.post(
            f"/api/attempts/{session['attempt_id']}/submit",
            headers=headers,
            json={"answers": answers},
        )
        assert r.status_code == 200

    board = client.get(f"/api/quizzes/{quiz_id}/leaderboard", headers=student).json()
    assert [(e["rank"], e["student_name"], e["score"]) for e in board["entries"]] == [
        (1, "Bob", 6.0),
        (2, "Alice", 2.0),
    ]
    assert [e["is_me"] for e in board["entries"]] == [False, True]

    stats = client.get(f"/api/quizzes/{quiz_id}/stats", headers=teacher).json()
    assert stats["submitted_count"] == 2
    assert stats["scores"]["mean"] == 4.0 and stats["scores"]["pass_rate"] == 0.5
    assert len(stats["questions"]) == 3

    # Grading rules and existing questions are frozen once attempts exist.
    locked = client.patch(f"/api/quizzes/{quiz_id}", headers=teacher, json={"points_correct": 5})
    assert locked.status_code == 409 and locked.json()["code"] == "quiz_locked"
    question_id = next(iter(correct))
    assert (
        client.delete(
            f"/api/quizzes/{quiz_id}/questions/{question_id}", headers=teacher
        ).status_code
        == 409
    )
    renamed = client.patch(
        f"/api/quizzes/{quiz_id}", headers=teacher, json={"title": "Nouveau titre"}
    )
    assert renamed.status_code == 200

    # The teacher can read a student's correction; deleting the quiz cascades.
    my = client.get("/api/attempts/me", headers=student).json()
    assert len(my) == 1
    assert (
        client.get(f"/api/attempts/{my[0]['attempt_id']}/result", headers=teacher).status_code
        == 200
    )
    assert client.delete(f"/api/quizzes/{quiz_id}", headers=teacher).status_code == 204
    assert client.get("/api/attempts/me", headers=student).json() == []
