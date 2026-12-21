"""An administrator gives a temporary password to a user who forgot theirs."""

import re

import pytest

from app.domain.passwords import generate_temporary_password
from app.schemas.auth import check_password_policy
from tests.conftest import PASSWORD, register

NEW_PASSWORD = "Silver-Lynx-58"


@pytest.fixture
def admin(client) -> dict:
    return register(client, "boss@example.com", "admin", "Boss")


def user_id(client, headers) -> int:
    return client.get("/api/auth/me", headers=headers).json()["id"]


def login(client, password, email="alice@example.com"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def bearer(response) -> dict:
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def reset(client, admin, target_id):
    return client.post(f"/api/admin/users/{target_id}/password-reset", headers=admin)


def test_temporary_passwords_are_random_readable_and_valid():
    passwords = {generate_temporary_password() for _ in range(200)}
    assert len(passwords) == 200
    for password in passwords:
        assert re.fullmatch(r"[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}", password)
        assert not set(password) & set("01oil")
        assert check_password_policy(password) == password


def test_full_reset_flow(client, admin, student):
    response = reset(client, admin, user_id(client, student))
    assert response.status_code == 200, response.text
    temporary = response.json()["temporary_password"]
    assert response.json()["user"]["must_change_password"] is True

    # The old password and the open sessions stop working.
    assert client.get("/api/auth/me", headers=student).json()["code"] == "token_revoked"
    assert login(client, PASSWORD).status_code == 401

    # The temporary one logs in, but only to choose a new password.
    logged = login(client, temporary)
    assert logged.status_code == 200
    assert logged.json()["user"]["must_change_password"] is True
    session = bearer(logged)
    assert client.get("/api/auth/me", headers=session).status_code == 200
    for blocked in (
        client.get("/api/quizzes", headers=session),
        client.get("/api/attempts/me", headers=session),
        client.patch("/api/auth/me", headers=session, json={"full_name": "New Name"}),
    ):
        assert (blocked.status_code, blocked.json()["code"]) == (403, "password_change_required")

    changed = client.post(
        "/api/auth/me/password",
        headers=session,
        json={"current_password": temporary, "new_password": NEW_PASSWORD},
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["user"]["must_change_password"] is False
    assert client.get("/api/quizzes", headers=bearer(changed)).status_code == 200
    assert login(client, temporary).status_code == 401
    assert login(client, NEW_PASSWORD).status_code == 200


def test_keeping_the_temporary_password_is_refused(client, admin, student):
    temporary = reset(client, admin, user_id(client, student)).json()["temporary_password"]
    response = client.post(
        "/api/auth/me/password",
        headers=bearer(login(client, temporary)),
        json={"current_password": temporary, "new_password": temporary},
    )
    assert response.json()["code"] == "password_unchanged"


def test_reset_lifts_the_login_lockout(client, admin, student):
    target = user_id(client, student)
    for _ in range(5):
        login(client, "Wrong-Guess-1")
    assert login(client, PASSWORD).status_code == 429
    temporary = reset(client, admin, target).json()["temporary_password"]
    assert login(client, temporary).status_code == 200


def test_reset_is_audited_without_the_password(client, admin, student):
    response = reset(client, admin, user_id(client, student))
    events = client.get("/api/admin/audit", headers=admin)
    event = events.json()[0]
    assert (event["action"], event["actor_email"], event["target_email"]) == (
        "password_reset",
        "boss@example.com",
        "alice@example.com",
    )
    assert response.json()["temporary_password"] not in events.text


def test_who_can_be_reset_and_by_whom(client, admin, teacher, student):
    other_admin = register(client, "second@example.com", "admin", "Second")
    student_id = user_id(client, student)
    for headers in (teacher, student):
        assert reset(client, headers, student_id).status_code == 403
    assert client.post(f"/api/admin/users/{student_id}/password-reset").status_code == 401

    own = reset(client, admin, user_id(client, admin))
    assert (own.status_code, own.json()["code"]) == (409, "cannot_reset_own_password")
    peer = reset(client, admin, user_id(client, other_admin))
    assert (peer.status_code, peer.json()["code"]) == (403, "cannot_reset_admin_password")
    assert reset(client, admin, 999999).status_code == 404
    assert reset(client, admin, user_id(client, teacher)).status_code == 200
