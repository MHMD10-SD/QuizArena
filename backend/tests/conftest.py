"""Shared fixtures. Tests never touch a production database.

By default they run on an isolated in-memory SQLite database. Set TEST_DATABASE_URL to a
throw-away PostgreSQL database (as the CI does) to run the same tests on PostgreSQL;
every table is created before and dropped after each test.
"""

import os

# Must be set before the app is imported.
os.environ["JWT_SECRET_KEY"] = "pytest-only-secret-key-0123456789-abcdefghij"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["NETWORK_MARGIN_SECONDS"] = "10"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, event  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.core.config import normalize_database_url  # noqa: E402
from app.core.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base, User, UserRole  # noqa: E402

PASSWORD = "Blue-Falcon-73"


TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")


def _make_engine():
    if TEST_DATABASE_URL:
        return create_engine(normalize_database_url(TEST_DATABASE_URL))

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_connection, _record):
        dbapi_connection.execute("PRAGMA foreign_keys=ON")

    return engine


@pytest.fixture
def session_factory():
    engine = _make_engine()
    Base.metadata.drop_all(engine)  # clean slate even if a previous run was interrupted
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    yield factory
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def client(session_factory):
    def override_get_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def set_role(email: str, role: str) -> None:
    """What an administrator does: change an account's role (directly in the test database)."""
    sessions = app.dependency_overrides[get_db]()
    db = next(sessions)
    try:
        user = db.query(User).filter_by(email=email).one()
        user.role = UserRole(role)
        db.commit()
    finally:
        sessions.close()


def register(
    client: TestClient, email: str, role: str = "student", name: str = "Test User"
) -> dict:
    """Sign up (always a student), then promote the account when another role is needed."""
    response = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": name, "password": PASSWORD},
    )
    assert response.status_code == 201, response.text
    assert response.json()["user"]["role"] == "student"
    if role != "student":
        set_role(email, role)
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def teacher(client) -> dict:
    return register(client, "prof@example.com", "teacher", "Prof Test")


@pytest.fixture
def student(client) -> dict:
    return register(client, "alice@example.com", "student", "Alice")


@pytest.fixture
def other_student(client) -> dict:
    return register(client, "bob@example.com", "student", "Bob")


def question_payload(text: str, difficulty: str = "medium", correct: int = 0) -> dict:
    return {
        "text": text,
        "difficulty": difficulty,
        "choices": [{"text": f"choice {i}", "is_correct": i == correct} for i in range(4)],
    }


@pytest.fixture
def published_quiz(client, teacher) -> dict:
    """Published quiz: 3 questions, +2 / -0.5, 5 minutes, 1 attempt allowed."""
    response = client.post(
        "/api/quizzes",
        headers=teacher,
        json={
            "title": "Quiz de test",
            "duration_seconds": 300,
            "points_correct": 2,
            "penalty_wrong": 0.5,
        },
    )
    assert response.status_code == 201, response.text
    quiz = response.json()
    for index, difficulty in enumerate(["easy", "medium", "hard"]):
        r = client.post(
            f"/api/quizzes/{quiz['id']}/questions",
            headers=teacher,
            json=question_payload(f"Question {index} ?", difficulty, correct=index),
        )
        assert r.status_code == 201, r.text
    r = client.patch(f"/api/quizzes/{quiz['id']}", headers=teacher, json={"is_published": True})
    assert r.status_code == 200, r.text
    return r.json()
