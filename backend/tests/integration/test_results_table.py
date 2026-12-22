"""Rank and time taken in the teacher's results (source of the CSV export)."""

from datetime import timedelta

from app.core.clock import utcnow
from app.services import attempt_service, stats_service
from tests.integration.test_attempt_flow import correct_choice_ids


def take(client, headers, quiz_id, correct, right_answers):
    session = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=headers).json()
    ids = [q["question_id"] for q in session["questions"]][:right_answers]
    answers = [{"question_id": i, "choice_id": correct[i]} for i in ids]
    url = f"/api/attempts/{session['attempt_id']}/submit"
    assert client.post(url, headers=headers, json={"answers": answers}).status_code == 200
    return session["attempt_id"]


def test_only_the_best_attempt_is_ranked(client, teacher, student, other_student, published_quiz):
    quiz_id = published_quiz["id"]
    client.patch(f"/api/quizzes/{quiz_id}", headers=teacher, json={"max_attempts": 3})
    correct = correct_choice_ids(client, teacher, quiz_id)
    weak = take(client, student, quiz_id, correct, 1)
    best = take(client, student, quiz_id, correct, 3)
    second = take(client, other_student, quiz_id, correct, 2)
    running = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=other_student).json()

    stats = client.get(f"/api/quizzes/{quiz_id}/stats", headers=teacher).json()
    rows = {row["attempt_id"]: row for row in stats["attempts"]}
    assert {i: row["rank"] for i, row in rows.items()} == {
        weak: None,
        best: 1,
        second: 2,
        running["attempt_id"]: None,
    }
    assert rows[best]["time_taken_seconds"] >= 0
    assert rows[running["attempt_id"]]["time_taken_seconds"] is None

    # Same ranking as the public leaderboard.
    board = client.get(f"/api/quizzes/{quiz_id}/leaderboard", headers=teacher).json()
    assert [(e["attempt_id"], e["rank"]) for e in board["entries"]] == [(best, 1), (second, 2)]


def test_an_expired_attempt_took_the_whole_time(
    client, teacher, student, published_quiz, monkeypatch
):
    quiz_id = published_quiz["id"]
    client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student)
    late = utcnow() + timedelta(hours=1)
    monkeypatch.setattr(attempt_service, "utcnow", lambda: late)
    monkeypatch.setattr(stats_service, "utcnow", lambda: late)

    row = client.get(f"/api/quizzes/{quiz_id}/stats", headers=teacher).json()["attempts"][0]
    assert (row["status"], row["time_taken_seconds"], row["rank"]) == ("expired", 300, 1)
