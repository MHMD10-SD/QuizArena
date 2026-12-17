from pathlib import Path

import httpx
import pytest

from app.core.exceptions import UnprocessableError
from app.services import opentdb_client

SAMPLES = Path(__file__).resolve().parents[2] / "samples"


def make_quiz(client, teacher) -> int:
    return client.post(
        "/api/quizzes", headers=teacher, json={"title": "Import", "duration_seconds": 600}
    ).json()["id"]


def test_dirty_csv_import_report(client, teacher):
    quiz_id = make_quiz(client, teacher)
    content = (SAMPLES / "questions_reseaux_sale.csv").read_bytes()
    response = client.post(
        f"/api/quizzes/{quiz_id}/imports/file",
        headers=teacher,
        files={"file": ("questions_reseaux_sale.csv", content, "text/csv")},
    )
    assert response.status_code == 201, response.text
    report = response.json()
    assert report["source"] == "csv"
    assert report["total_rows"] == report["imported_count"] + report["rejected_count"]
    assert report["imported_count"] == 11 and report["rejected_count"] == 8
    assert all(row["reason"] and row["line"] > 1 for row in report["rejected_rows"])

    questions = client.get(f"/api/quizzes/{quiz_id}/questions", headers=teacher).json()
    assert len(questions) == 11
    assert all(sum(c["is_correct"] for c in q["choices"]) == 1 for q in questions)

    # Importing the same file again: every valid row is now a duplicate of the quiz.
    again = client.post(
        f"/api/quizzes/{quiz_id}/imports/file",
        headers=teacher,
        files={"file": ("questions_reseaux_sale.csv", content, "text/csv")},
    ).json()
    assert again["imported_count"] == 0
    assert (
        client.get(f"/api/quizzes/{quiz_id}/imports", headers=teacher).json()[0]["id"]
        == again["id"]
    )


def test_file_import_errors(client, teacher, student):
    quiz_id = make_quiz(client, teacher)
    url = f"/api/quizzes/{quiz_id}/imports/file"

    wrong_type = client.post(
        url, headers=teacher, files={"file": ("q.txt", b"hello", "text/plain")}
    )
    assert wrong_type.status_code == 400 and wrong_type.json()["code"] == "unsupported_file_type"

    broken = client.post(
        url, headers=teacher, files={"file": ("q.json", b"{oops", "application/json")}
    )
    assert broken.status_code == 422 and broken.json()["code"] == "invalid_import_file"

    huge = client.post(
        url, headers=teacher, files={"file": ("q.csv", b"a" * 1_000_001, "text/csv")}
    )
    assert huge.status_code == 400 and huge.json()["code"] == "file_too_large"

    forbidden = client.post(url, headers=student, files={"file": ("q.csv", b"x", "text/csv")})
    assert forbidden.status_code == 403


def test_opentdb_import(client, teacher, monkeypatch):
    quiz_id = make_quiz(client, teacher)
    api_payload = {
        "response_code": 0,
        "results": [
            {
                "type": "multiple",
                "difficulty": "easy",
                "category": "Science: Computers",
                "question": "What does &quot;CPU&quot; stand for?",
                "correct_answer": "Central Processing Unit",
                "incorrect_answers": [
                    "Computer Personal Unit",
                    "Central Process Unit",
                    "Core Unit",
                ],
            },
            {
                "type": "multiple",
                "difficulty": "hard",
                "category": "Science: Computers",
                "question": "Duplicate answers?",
                "correct_answer": "Same",
                "incorrect_answers": ["Same", "Other", "Third"],
            },
        ],
    }

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.params["type"] == "multiple"
        assert request.url.params["category"] == "18"
        return httpx.Response(200, json=api_payload)

    original = opentdb_client.fetch_questions
    monkeypatch.setattr(
        opentdb_client,
        "fetch_questions",
        lambda *args, **kwargs: original(*args, transport=httpx.MockTransport(handler)),
    )
    response = client.post(
        f"/api/quizzes/{quiz_id}/imports/opentdb",
        headers=teacher,
        json={"amount": 2, "category": 18},
    )
    assert response.status_code == 201, response.text
    report = response.json()
    assert (report["imported_count"], report["rejected_count"]) == (1, 1)
    question = client.get(f"/api/quizzes/{quiz_id}/questions", headers=teacher).json()[0]
    assert question["text"] == 'What does "CPU" stand for?'  # HTML entities decoded
    assert question["source"] == "opentdb"


def test_opentdb_outage_returns_clean_503(client, teacher, monkeypatch):
    quiz_id = make_quiz(client, teacher)

    def handler(_request):
        raise httpx.ConnectTimeout("timed out")

    original = opentdb_client.fetch_questions
    monkeypatch.setattr(
        opentdb_client,
        "fetch_questions",
        lambda *args, **kwargs: original(*args, transport=httpx.MockTransport(handler)),
    )
    response = client.post(
        f"/api/quizzes/{quiz_id}/imports/opentdb", headers=teacher, json={"amount": 5}
    )
    assert response.status_code == 503
    assert response.json()["code"] == "opentdb_timeout"


def test_opentdb_rejects_unknown_category_before_any_network_call():
    def handler(_request):  # pragma: no cover - must never be called
        raise AssertionError("no HTTP call expected")

    with pytest.raises(UnprocessableError) as error:
        opentdb_client.fetch_questions(5, 999, None, transport=httpx.MockTransport(handler))
    assert error.value.code == "invalid_category"
