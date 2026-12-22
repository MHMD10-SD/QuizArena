"""Brute-force limits, token revocation, security headers, audit log, password policy."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.config import get_settings
from app.services import auth_service
from tests.conftest import PASSWORD, question_payload, register

LOGIN = "/api/auth/login"


def login(client, email, password):
    return client.post(LOGIN, json={"email": email, "password": password})


@pytest.fixture
def clock(monkeypatch):
    """Controllable time for the rate limits."""
    state = {"now": datetime.now(UTC)}
    monkeypatch.setattr(auth_service, "utcnow", lambda: state["now"])

    def advance(**delta):
        state["now"] += timedelta(**delta)

    return advance


# ------------------------------------------------------------------ brute force


def test_account_is_locked_after_five_wrong_passwords(client, student, clock):
    for _ in range(5):
        assert login(client, "alice@example.com", "Wrong-guess-1").status_code == 401

    blocked = login(client, "alice@example.com", PASSWORD)  # even the RIGHT password
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "too_many_attempts"
    assert int(blocked.headers["Retry-After"]) > 0
    assert blocked.json()["params"]["retry_after_seconds"] == int(blocked.headers["Retry-After"])

    clock(minutes=16)  # the window has passed
    assert login(client, "alice@example.com", PASSWORD).status_code == 200


def test_a_successful_login_resets_the_counter(client, student, clock):
    for _ in range(4):
        login(client, "alice@example.com", "Wrong-guess-1")
    assert login(client, "alice@example.com", PASSWORD).status_code == 200
    for _ in range(4):
        assert login(client, "alice@example.com", "Wrong-guess-1").status_code == 401
    assert login(client, "alice@example.com", PASSWORD).status_code == 200


def test_unknown_emails_are_throttled_too(client, clock):
    for _ in range(5):
        assert login(client, "ghost@example.com", "Wrong-guess-1").status_code == 401
    assert login(client, "ghost@example.com", "Wrong-guess-1").status_code == 429


def test_one_address_trying_many_accounts_is_blocked(client, monkeypatch, clock):
    monkeypatch.setattr(get_settings(), "login_max_failures_per_ip", 3)
    for index in range(3):
        login(client, f"victim{index}@example.com", "Wrong-guess-1")
    assert login(client, "another@example.com", "Wrong-guess-1").status_code == 429


def test_sign_ups_are_rate_limited_per_address(client, monkeypatch, clock):
    monkeypatch.setattr(get_settings(), "register_max_per_ip", 2)
    register(client, "one@example.com")
    register(client, "two@example.com")
    third = client.post(
        "/api/auth/register",
        json={"email": "three@example.com", "full_name": "Third", "password": PASSWORD},
    )
    assert third.status_code == 429 and third.json()["code"] == "too_many_attempts"


# ------------------------------------------------------------------ tokens


def test_logout_revokes_the_token(client, student):
    assert client.get("/api/auth/me", headers=student).status_code == 200
    assert client.post("/api/auth/logout", headers=student).status_code == 204

    stolen = client.get("/api/auth/me", headers=student)
    assert stolen.status_code == 401 and stolen.json()["code"] == "token_revoked"

    fresh = login(client, "alice@example.com", PASSWORD).json()["access_token"]
    assert (
        client.get("/api/auth/me", headers={"Authorization": f"Bearer {fresh}"}).status_code == 200
    )


def test_tokens_without_version_are_refused(client, student):
    settings = get_settings()
    old_style = jwt.encode(
        {"sub": "1", "role": "admin", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_style}"})
    assert response.status_code == 401 and response.json()["code"] == "invalid_token"


def test_forged_token_is_refused(client):
    forged = jwt.encode(
        {"sub": "1", "ver": 0, "exp": datetime.now(UTC) + timedelta(minutes=5)},
        "not-the-server-secret-key-0123456789",
        algorithm="HS256",
    )
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert response.status_code == 401


# ------------------------------------------------------------------ headers


def test_security_headers(client, student):
    api = client.get("/api/quizzes", headers=student)
    assert api.headers["X-Content-Type-Options"] == "nosniff"
    assert api.headers["X-Frame-Options"] == "DENY"
    assert api.headers["Referrer-Policy"] == "no-referrer"
    assert "default-src 'none'" in api.headers["Content-Security-Policy"]
    assert api.headers["Cache-Control"] == "no-store"
    assert "Strict-Transport-Security" not in api.headers  # development

    docs = client.get("/docs")
    assert docs.status_code == 200
    assert "Content-Security-Policy" not in docs.headers  # Swagger UI needs its CDN
    assert docs.headers["X-Frame-Options"] == "DENY"


# ------------------------------------------------------------------ audit log


def test_role_changes_and_quiz_deletions_are_audited(client, teacher, student):
    admin = register(client, "boss@example.com", "admin", "Boss")
    alice_id = client.get("/api/auth/me", headers=student).json()["id"]
    client.patch(f"/api/admin/users/{alice_id}/role", headers=admin, json={"role": "teacher"})

    quiz = client.post(
        "/api/quizzes", headers=teacher, json={"title": "À supprimer", "duration_seconds": 60}
    ).json()
    client.post(
        f"/api/quizzes/{quiz['id']}/questions", headers=teacher, json=question_payload("Q ?")
    )
    assert client.delete(f"/api/quizzes/{quiz['id']}", headers=teacher).status_code == 204

    events = client.get("/api/admin/audit", headers=admin).json()
    assert [e["action"] for e in events] == ["quiz_deleted", "role_changed"]
    deleted, changed = events
    assert deleted["actor_name"] == "Prof Test"
    assert deleted["details"] == {"quiz_id": quiz["id"], "title": "À supprimer", "attempts": 0}
    assert (changed["actor_email"], changed["target_email"]) == (
        "boss@example.com",
        "alice@example.com",
    )
    assert changed["details"] == {"from": "student", "to": "teacher"}
    assert changed["ip"] == "testclient"

    assert client.get("/api/admin/audit", headers=teacher).status_code == 403


def test_unchanged_role_is_not_audited(client, student):
    admin = register(client, "boss@example.com", "admin", "Boss")
    alice_id = client.get("/api/auth/me", headers=student).json()["id"]
    client.patch(f"/api/admin/users/{alice_id}/role", headers=admin, json={"role": "student"})
    assert client.get("/api/admin/audit", headers=admin).json() == []


# ------------------------------------------------------------------ password policy


@pytest.mark.parametrize(
    ("password", "error_type"),
    [
        ("azerty123", "password_too_common"),
        ("abcdefghij", "password_too_weak"),
        ("Nadia-2026-x", "password_contains_personal_info"),
    ],
)
def test_weak_passwords_are_refused_with_a_translatable_type(client, password, error_type):
    response = client.post(
        "/api/auth/register",
        json={"email": "nadia@example.com", "full_name": "Nadia Test", "password": password},
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == error_type
