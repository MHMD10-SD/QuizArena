"""Figures of the teacher's dashboard."""

from datetime import timedelta

from app.core.clock import utcnow
from app.services import stats_service
from tests.conftest import register

URL = "/api/quizzes/overview"


def take(client, student, quiz_id, right: int, wrong: int = 0) -> int:
    """Take the quiz with this many right and wrong answers (the first choice is right in the
    first question, the second in the second...: see published_quiz)."""
    session = client.post(f"/api/quizzes/{quiz_id}/attempts", headers=student).json()
    answers = []
    for position, question in enumerate(session["questions"]):
        number = int(question["text"].split()[1])  # "Question 1 ?"
        good = f"choice {number}"
        want_right = position < right
        if position >= right + wrong:
            continue
        choice = next(c for c in question["choices"] if (c["text"] == good) is want_right)
        answers.append({"question_id": question["question_id"], "choice_id": choice["id"]})
    url = f"/api/attempts/{session['attempt_id']}/submit"
    assert client.post(url, headers=student, json={"answers": answers}).status_code == 200
    return session["attempt_id"]


def test_no_attempt_yet(client, teacher, published_quiz):
    assert client.get(URL, headers=teacher).json() == {
        "student_count": 0,
        "finished_count": 0,
        "average": None,
        "quizzes": [],
        "recent": [],
    }


def test_figures_over_all_quizzes(client, teacher, student, other_student, published_quiz):
    take(client, student, published_quiz["id"], right=3)  # 6 / 6
    last = take(client, other_student, published_quiz["id"], right=0, wrong=3)  # -1.5: 0 %

    overview = client.get(URL, headers=teacher).json()
    assert (overview["student_count"], overview["finished_count"]) == (2, 2)
    assert overview["average"] == 0.5
    assert overview["quizzes"] == [
        {"quiz_id": published_quiz["id"], "participants": 2, "average": 0.5}
    ]
    latest = overview["recent"][0]
    assert (latest["attempt_id"], latest["student_name"], latest["ratio"]) == (last, "Bob", 0)
    assert overview["recent"][1]["ratio"] == 1


def test_a_running_attempt_counts_once_its_time_is_over(
    client, teacher, student, published_quiz, monkeypatch
):
    client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=student)
    running = client.get(URL, headers=teacher).json()
    assert (running["student_count"], running["finished_count"]) == (1, 0)
    assert running["average"] is None and running["recent"] == []

    monkeypatch.setattr(stats_service, "utcnow", lambda: utcnow() + timedelta(hours=1))
    over = client.get(URL, headers=teacher).json()
    assert (over["finished_count"], over["average"]) == (1, 0)


def test_each_teacher_sees_only_their_own_figures(client, teacher, student, published_quiz):
    take(client, student, published_quiz["id"], right=1)
    colleague = register(client, "prof2@example.com", "teacher", "Collègue")
    assert client.get(URL, headers=colleague).json()["student_count"] == 0
    assert client.get(URL, headers=student).status_code == 403
    assert client.get(URL).status_code == 401
