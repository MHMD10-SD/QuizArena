"""A login stays alive while the app is used, and always during a quiz."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.config import get_settings
from app.core.security import create_access_token, decode_access_token
from app.domain.session import can_renew
from app.services import auth_service

ME = "/api/auth/me"
REFRESH = "/api/auth/refresh"


def token_of(headers: dict) -> str:
    return headers["Authorization"].removeprefix("Bearer ")


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def session_from(client, headers, hours_ago: float) -> dict:
    """The same user, with a session opened `hours_ago` and renewed since."""
    user = client.get(ME, headers=headers).json()
    started = datetime.now(UTC) - timedelta(hours=hours_ago)
    version = decode_access_token(token_of(headers))["ver"]
    return bearer(create_access_token(user["id"], user["role"], version, started)[0])


@pytest.mark.parametrize(
    "hours, running, expected",
    [(0, False, True), (11.9, False, True), (12, False, False), (12, True, True)],
)
def test_renewal_rule(hours, running, expected):
    now = datetime(2026, 12, 21, 20, 0, tzinfo=UTC)
    started = now - timedelta(hours=hours)
    assert can_renew(started_at=started, now=now, max_hours=12, attempt_running=running) is expected


def test_a_session_in_use_is_renewed(client, student):
    old = session_from(client, student, hours_ago=3)
    response = client.post(REFRESH, headers=old)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["expires_in"] == get_settings().access_token_expire_minutes * 60
    assert body["user"]["email"] == "alice@example.com"

    renewed = body["access_token"]
    assert client.get(ME, headers=bearer(renewed)).status_code == 200
    # The original login time is kept: renewing does not reset the 12 h limit.
    before, after = decode_access_token(token_of(old)), decode_access_token(renewed)
    assert after["auth_time"] == before["auth_time"]
    # Requests already sent with the previous token are not broken.
    assert client.get(ME, headers=old).status_code == 200


def test_a_session_cannot_be_renewed_for_ever(client, student):
    response = client.post(REFRESH, headers=session_from(client, student, hours_ago=12.1))
    assert (response.status_code, response.json()["code"]) == (403, "session_limit_reached")


def test_a_running_quiz_is_never_interrupted(client, student, published_quiz):
    old = session_from(client, student, hours_ago=13)
    started = client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=old)
    assert started.status_code == 201
    assert client.post(REFRESH, headers=old).status_code == 200

    # The exception ends with the attempt.
    attempt_id = started.json()["attempt_id"]
    client.post(f"/api/attempts/{attempt_id}/submit", headers=old, json={})
    assert client.post(REFRESH, headers=old).status_code == 403


def test_an_abandoned_attempt_does_not_keep_the_session(
    client, student, published_quiz, monkeypatch
):
    old = session_from(client, student, hours_ago=13)
    client.post(f"/api/quizzes/{published_quiz['id']}/attempts", headers=old)
    later = datetime.now(UTC) + timedelta(minutes=6)  # the quiz lasts 5 minutes
    monkeypatch.setattr(auth_service, "utcnow", lambda: later)
    assert client.post(REFRESH, headers=old).status_code == 403


def test_renewal_needs_a_valid_session(client, student):
    assert client.post(REFRESH).status_code == 401
    client.post("/api/auth/logout", headers=student)
    revoked = client.post(REFRESH, headers=student)
    assert (revoked.status_code, revoked.json()["code"]) == (401, "token_revoked")


def test_an_expired_token_cannot_be_renewed(client, student):
    payload = decode_access_token(token_of(student))
    payload["exp"] = datetime.now(UTC) - timedelta(seconds=5)
    settings = get_settings()
    expired = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    response = client.post(REFRESH, headers=bearer(expired))
    assert (response.status_code, response.json()["code"]) == (401, "token_expired")


def test_tokens_issued_before_this_feature_can_be_renewed(client, student):
    payload = decode_access_token(token_of(student))
    del payload["auth_time"]
    settings = get_settings()
    previous = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    assert client.post(REFRESH, headers=bearer(previous)).status_code == 200
