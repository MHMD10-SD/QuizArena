from tests.conftest import PASSWORD, question_payload, register


def test_register_login_and_me(client):
    headers = register(client, "new@example.com", "student", "Nouvel Étudiant")

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "new@example.com" and me.json()["role"] == "student"

    login = client.post("/api/auth/login", json={"email": "NEW@example.com", "password": PASSWORD})
    assert login.status_code == 200
    assert login.json()["token_type"] == "bearer" and login.json()["expires_in"] > 0


def test_password_is_hashed_with_bcrypt(client, session_factory):
    from app.models import User

    register(client, "hash@example.com", "teacher")
    with session_factory() as db:
        user = db.query(User).filter_by(email="hash@example.com").one()
    assert user.hashed_password != PASSWORD
    assert user.hashed_password.startswith("$2")  # bcrypt prefix


def test_auth_errors(client):
    register(client, "dup@example.com", "student")
    duplicate = client.post(
        "/api/auth/register",
        json={
            "email": "dup@example.com",
            "full_name": "X Y",
            "password": PASSWORD,
        },
    )
    assert duplicate.status_code == 409 and duplicate.json()["code"] == "email_taken"

    wrong = client.post(
        "/api/auth/login", json={"email": "dup@example.com", "password": "Wrong1234"}
    )
    assert wrong.status_code == 401

    weak = client.post(
        "/api/auth/register",
        json={
            "email": "weak@example.com",
            "full_name": "X Y",
            "password": "short",
        },
    )
    assert weak.status_code == 422

    assert client.get("/api/quizzes").status_code == 401
    bad_token = client.get("/api/quizzes", headers={"Authorization": "Bearer not-a-jwt"})
    assert bad_token.status_code == 401 and bad_token.json()["code"] == "invalid_token"


def test_role_and_ownership_checks(client, teacher, student, published_quiz):
    quiz_id = published_quiz["id"]

    # A student cannot create a quiz nor see the questions with their answers.
    assert (
        client.post(
            "/api/quizzes", headers=student, json={"title": "Hack", "duration_seconds": 60}
        ).status_code
        == 403
    )
    assert client.get(f"/api/quizzes/{quiz_id}/questions", headers=student).status_code == 403

    # Another teacher cannot modify, read answers of, or delete someone else's quiz.
    intruder = register(client, "intruder@example.com", "teacher")
    assert (
        client.patch(
            f"/api/quizzes/{quiz_id}", headers=intruder, json={"title": "Pwned"}
        ).status_code
        == 403
    )
    assert client.get(f"/api/quizzes/{quiz_id}/questions", headers=intruder).status_code == 403
    assert (
        client.post(
            f"/api/quizzes/{quiz_id}/questions", headers=intruder, json=question_payload("X ?")
        ).status_code
        == 403
    )
    assert client.delete(f"/api/quizzes/{quiz_id}", headers=intruder).status_code == 403
    assert client.get(f"/api/quizzes/{quiz_id}/stats", headers=intruder).status_code == 403

    # A teacher cannot take a quiz.
    assert client.post(f"/api/quizzes/{quiz_id}/attempts", headers=teacher).status_code == 403


def test_drafts_are_invisible_to_students(client, teacher, student):
    draft = client.post(
        "/api/quizzes", headers=teacher, json={"title": "Brouillon", "duration_seconds": 60}
    ).json()
    assert client.get(f"/api/quizzes/{draft['id']}", headers=student).status_code == 404
    assert client.post(f"/api/quizzes/{draft['id']}/attempts", headers=student).status_code == 404
    assert draft["id"] not in [q["id"] for q in client.get("/api/quizzes", headers=student).json()]


def test_publication_requires_enough_questions(client, teacher):
    quiz = client.post(
        "/api/quizzes",
        headers=teacher,
        json={"title": "Tirage", "duration_seconds": 60, "hard_count": 2},
    ).json()
    empty = client.patch(f"/api/quizzes/{quiz['id']}", headers=teacher, json={"is_published": True})
    assert empty.status_code == 409 and empty.json()["code"] == "quiz_not_publishable"

    client.post(
        f"/api/quizzes/{quiz['id']}/questions",
        headers=teacher,
        json=question_payload("H1 ?", "hard"),
    )
    short = client.patch(f"/api/quizzes/{quiz['id']}", headers=teacher, json={"is_published": True})
    assert short.status_code == 409 and "1 disponible" in short.json()["detail"]

    client.post(
        f"/api/quizzes/{quiz['id']}/questions",
        headers=teacher,
        json=question_payload("H2 ?", "hard"),
    )
    ok = client.patch(f"/api/quizzes/{quiz['id']}", headers=teacher, json={"is_published": True})
    assert ok.status_code == 200 and ok.json()["questions_per_attempt"] == 2


def test_question_validation(client, teacher):
    quiz = client.post(
        "/api/quizzes", headers=teacher, json={"title": "Validation", "duration_seconds": 60}
    ).json()
    url = f"/api/quizzes/{quiz['id']}/questions"
    two_correct = question_payload("Q ?")
    two_correct["choices"][1]["is_correct"] = True
    assert client.post(url, headers=teacher, json=two_correct).status_code == 422

    one_choice = {"text": "Q ?", "choices": [{"text": "a", "is_correct": True}]}
    assert client.post(url, headers=teacher, json=one_choice).status_code == 422

    assert client.post(url, headers=teacher, json=question_payload("Unique ?")).status_code == 201
    duplicate = client.post(url, headers=teacher, json=question_payload("  unique ? "))
    assert duplicate.status_code == 409


def test_health_and_cors(client):
    assert client.get("/health").json() == {"status": "ok"}
    allowed = client.options(
        "/api/quizzes",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"
    blocked = client.options(
        "/api/quizzes",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in blocked.headers
