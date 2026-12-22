"""Profile management: display name and password change."""

from datetime import UTC, datetime, timedelta

import pytest

from app.services import auth_service
from tests.conftest import PASSWORD, register

ME = "/api/auth/me"
CHANGE = "/api/auth/me/password"
NEW_PASSWORD = "Silver-Lynx-58"


def change(client, headers, current=PASSWORD, new=NEW_PASSWORD):
    return client.post(
        CHANGE, headers=headers, json={"current_password": current, "new_password": new}
    )


def login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


@pytest.fixture
def clock(monkeypatch):
    state = {"now": datetime.now(UTC)}
    monkeypatch.setattr(auth_service, "utcnow", lambda: state["now"])

    def advance(**delta):
        state["now"] += timedelta(**delta)

    return advance


# ------------------------------------------------------------------ display name


def test_user_can_change_their_display_name(client, student):
    response = client.patch(ME, headers=student, json={"full_name": "  Alice Martin  "})
    assert response.status_code == 200
    assert response.json()["full_name"] == "Alice Martin"
    assert client.get(ME, headers=student).json()["full_name"] == "Alice Martin"


@pytest.mark.parametrize(
    "payload",
    [
        {"full_name": "A"},
        {"full_name": "x" * 121},
        {"full_name": "Alice", "role": "admin"},  # no privilege escalation through the profile
        {"full_name": "Alice", "email": "other@example.com"},
    ],
)
def test_profile_update_is_validated(client, student, payload):
    response = client.patch(ME, headers=student, json=payload)
    assert response.status_code == 422
    me = client.get(ME, headers=student).json()
    assert (me["role"], me["email"]) == ("student", "alice@example.com")


def test_profile_requires_authentication(client):
    assert client.patch(ME, json={"full_name": "Nobody"}).status_code == 401
    assert (
        client.post(CHANGE, json={"current_password": "x", "new_password": "y"}).status_code == 401
    )


# ------------------------------------------------------------------ password change


def test_password_change_signs_out_other_sessions_and_keeps_this_one(client, student):
    other_device = {
        "Authorization": f"Bearer {login(client, 'alice@example.com', PASSWORD).json()['access_token']}"
    }

    response = change(client, student)
    assert response.status_code == 200
    fresh = {"Authorization": f"Bearer {response.json()['access_token']}"}

    assert client.get(ME, headers=fresh).status_code == 200
    for old in (student, other_device):
        revoked = client.get(ME, headers=old)
        assert (revoked.status_code, revoked.json()["code"]) == (401, "token_revoked")

    assert login(client, "alice@example.com", PASSWORD).status_code == 401
    assert login(client, "alice@example.com", NEW_PASSWORD).status_code == 200


def test_wrong_current_password_is_refused_without_logging_out(client, student):
    response = change(client, student, current="Not-My-Password-1")
    assert (response.status_code, response.json()["code"]) == (400, "invalid_current_password")
    assert client.get(ME, headers=student).status_code == 200  # 400, not 401: still logged in
    assert login(client, "alice@example.com", PASSWORD).status_code == 200


def test_new_password_must_differ_from_the_current_one(client, student):
    response = change(client, student, new=PASSWORD)
    assert (response.status_code, response.json()["code"]) == (400, "password_unchanged")


@pytest.mark.parametrize(
    "new, expected",
    [
        ("short1", "string_too_short"),
        ("onlyletters", "password_too_weak"),
        ("password123", "password_too_common"),
    ],
)
def test_new_password_follows_the_sign_up_policy(client, student, new, expected):
    response = change(client, student, new=new)
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == expected


def test_new_password_must_not_contain_the_name_or_email(client):
    headers = register(client, "karima@example.com", name="Karima Benali")
    response = change(client, headers, new="Benali-2026x")
    assert (response.status_code, response.json()["code"]) == (
        400,
        "password_contains_personal_info",
    )


def test_wrong_current_passwords_count_towards_the_login_lockout(client, student, clock):
    for _ in range(5):
        assert change(client, student, current="Guess-0000a").status_code == 400
    locked = change(client, student)  # even the right current password is refused now
    assert locked.status_code == 429
    assert login(client, "alice@example.com", PASSWORD).status_code == 429
    clock(minutes=16)
    assert change(client, student).status_code == 200


def test_password_change_is_audited(client, student):
    admin = register(client, "boss@example.com", "admin", "Boss")
    assert change(client, student).status_code == 200
    event = client.get("/api/admin/audit", headers=admin).json()[0]
    assert event["action"] == "password_changed"
    assert (event["actor_email"], event["target_email"]) == (
        "alice@example.com",
        "alice@example.com",
    )
    assert event["details"] == {}
