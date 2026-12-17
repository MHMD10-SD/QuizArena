"""API errors expose a stable `code` and `params` so the frontend can translate them."""

from tests.conftest import question_payload


def test_publication_problems_are_structured(client, teacher):
    quiz = client.post(
        "/api/quizzes",
        headers=teacher,
        json={"title": "Tirage", "duration_seconds": 60, "hard_count": 3},
    ).json()
    empty = client.patch(f"/api/quizzes/{quiz['id']}", headers=teacher, json={"is_published": True})
    assert empty.json()["params"] == {"problems": [{"type": "no_questions"}]}

    client.post(
        f"/api/quizzes/{quiz['id']}/questions",
        headers=teacher,
        json=question_payload("H ?", "hard"),
    )
    short = client.patch(f"/api/quizzes/{quiz['id']}", headers=teacher, json={"is_published": True})
    assert short.json()["params"] == {
        "problems": [{"type": "shortage", "difficulty": "hard", "requested": 3, "available": 1}]
    }


def test_import_errors_and_report_rows_have_codes(client, teacher):
    quiz_id = client.post(
        "/api/quizzes", headers=teacher, json={"title": "Import", "duration_seconds": 60}
    ).json()["id"]
    url = f"/api/quizzes/{quiz_id}/imports/file"

    broken = client.post(
        url, headers=teacher, files={"file": ("q.csv", b"foo;bar\nx;y", "text/csv")}
    )
    assert broken.status_code == 422
    assert broken.json()["params"]["reason"] == "missing_columns"

    content = b"question;choice_a;choice_b;correct\nOk ?;a;b;A\n;a;b;A\n"
    report = client.post(
        url, headers=teacher, files={"file": ("q.csv", content, "text/csv")}
    ).json()
    assert report["rejected_rows"][0]["code"] == "missing_question"
    assert report["rejected_rows"][0]["params"] == {}

    other_errors = client.get("/api/quizzes/999999", headers=teacher).json()
    assert other_errors["code"] == "quiz_not_found" and other_errors["params"] == {}
