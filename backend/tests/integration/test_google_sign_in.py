"""Sign in with Google. A key pair generated here plays the part of Google: no network."""

import base64
import hashlib
import hmac
import json
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from jwt.algorithms import RSAAlgorithm
from jwt.exceptions import PyJWKClientConnectionError

from app.core.config import get_settings
from app.repositories import user_repo
from app.services import google_client
from tests.conftest import PASSWORD, register

CLIENT_ID = "1234567890-quizarena.apps.googleusercontent.com"
GOOGLE = "/api/auth/google"
NONCE = "n0nce-" * 7  # kept by the browser; Google only receives its SHA-256
ME = "/api/auth/me"

GOOGLE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


class FakeGoogleKeys(jwt.PyJWKClient):
    downloads = 0
    failure: Exception | None = None

    def fetch_data(self):
        self.downloads += 1
        if self.failure:
            raise self.failure
        jwk = json.loads(RSAAlgorithm.to_jwk(GOOGLE_KEY.public_key()))
        self._last_successful_fetch = time.monotonic()
        return {"keys": [{**jwk, "kid": "key-1", "use": "sig", "alg": "RS256"}]}


@pytest.fixture(autouse=True)
def keys(monkeypatch):
    fake = FakeGoogleKeys("https://google.test/certs")
    monkeypatch.setattr(google_client, "_google_keys", lambda: fake)
    monkeypatch.setattr(get_settings(), "google_client_id", CLIENT_ID)
    return fake


def credential(key=GOOGLE_KEY, algorithm="RS256", kid="key-1", **changes) -> str:
    """An ID token like Google's; a claim set to None is left out."""
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "google-123",
        "email": "Nadia.B@gmail.com",
        "email_verified": True,
        "name": "Nadia Benali",
        "nonce": base64.urlsafe_b64encode(hashlib.sha256(NONCE.encode()).digest())
        .rstrip(b"=")
        .decode(),
        "iat": now,
        "exp": now + 3600,
        **changes,
    }
    claims = {name: value for name, value in claims.items() if value is not None}
    return jwt.encode(claims, key, algorithm=algorithm, headers={"kid": kid})


def sign_in(client, token=None, **body):
    return client.post(GOOGLE, json={"credential": token or credential(), "nonce": NONCE, **body})


def bearer(response) -> dict:
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def result(response) -> tuple[int, str]:
    return response.status_code, response.json()["code"]


# ------------------------------------------------------------------ new account


def test_first_sign_in_creates_a_student_and_the_next_ones_find_it(client):
    first = sign_in(client)
    user = client.get(ME, headers=bearer(first)).json()
    assert (user["email"], user["full_name"], user["role"]) == (
        "nadia.b@gmail.com",
        "Nadia Benali",
        "student",
    )
    assert (user["has_password"], user["google_linked"]) == (False, True)

    # The Google account is recognised by its identifier, even after its email has changed.
    again = sign_in(client, credential(email="nadia.new@gmail.com"))
    assert again.json()["user"]["id"] == user["id"]
    assert again.json()["user"]["email"] == "nadia.b@gmail.com"


def test_a_role_cannot_be_chosen(client):
    assert sign_in(client, role="teacher").status_code == 422
    assert sign_in(client, credential(role="teacher")).json()["user"]["role"] == "student"


@pytest.mark.parametrize(
    "claims, expected",
    [
        ({"name": None}, "nadia.b"),  # never the whole email: names are shown in leaderboards
        ({"name": "  Nadia \n Benali "}, "Nadia Benali"),
        ({"name": "N" * 300}, "N" * 120),
        ({"name": "", "email": "n@gmail.com"}, "QuizArena"),
    ],
)
def test_display_name_is_always_valid(client, claims, expected):
    assert sign_in(client, credential(**claims)).json()["user"]["full_name"] == expected


def test_two_simultaneous_first_sign_ins_give_one_account(client, monkeypatch):
    user_id = sign_in(client).json()["user"]["id"]
    real, calls = user_repo.get_by_google_sub, []

    def not_there_yet(db, google_sub):
        calls.append(google_sub)
        return None if len(calls) == 1 else real(db, google_sub)

    monkeypatch.setattr(user_repo, "get_by_google_sub", not_there_yet)
    monkeypatch.setattr(user_repo, "get_by_email", lambda _db, _email: None)
    assert sign_in(client).json()["user"]["id"] == user_id


# ------------------------------------------------------------------ existing password account


def test_an_existing_account_needs_its_password_once(client):
    register(client, "nadia.b@gmail.com", "teacher", "Nadia B.")

    refused = sign_in(client)
    assert result(refused) == (409, "google_link_required")
    assert refused.json()["params"] == {"email": "nadia.b@gmail.com"}
    assert result(sign_in(client, password="Wrong-Pass-1")) == (401, "invalid_credentials")
    assert result(sign_in(client)) == (409, "google_link_required")  # still not connected

    linked = sign_in(client, password=PASSWORD).json()["user"]
    assert (linked["role"], linked["full_name"]) == ("teacher", "Nadia B.")  # nothing overwritten
    assert (linked["has_password"], linked["google_linked"]) == (True, True)
    assert sign_in(client).json()["user"]["id"] == linked["id"]  # no password any more

    login = {"email": "nadia.b@gmail.com", "password": PASSWORD}
    assert client.post("/api/auth/login", json=login).status_code == 200  # both ways work


def test_connecting_google_is_written_in_the_audit_log(client):
    register(client, "nadia.b@gmail.com")
    sign_in(client, password=PASSWORD)
    admin = register(client, "admin@example.com", "admin", "Admin")
    assert client.get("/api/admin/audit", headers=admin).json()[0]["action"] == "google_linked"


def test_guessing_the_password_while_connecting_is_locked_out(client):
    register(client, "nadia.b@gmail.com")
    for _ in range(5):
        assert sign_in(client, password="Wrong-Pass-1").status_code == 401
    assert result(sign_in(client, password=PASSWORD)) == (429, "too_many_attempts")


def test_an_account_stays_connected_to_one_google_account(client):
    sign_in(client)
    other = credential(sub="google-999")
    assert result(sign_in(client, other)) == (409, "google_account_mismatch")
    assert result(sign_in(client, other, password="x")) == (409, "google_account_mismatch")


# ------------------------------------------------------------------ account without a password


def test_google_only_account_has_no_password_until_an_admin_sets_one(client):
    signed_in = sign_in(client)
    login = {"email": "nadia.b@gmail.com", "password": PASSWORD}
    assert result(client.post("/api/auth/login", json=login)) == (401, "invalid_credentials")
    change = {"current_password": "x", "new_password": PASSWORD}
    response = client.post(f"{ME}/password", headers=bearer(signed_in), json=change)
    assert result(response) == (400, "no_password")

    admin = register(client, "admin@example.com", "admin", "Admin")
    user_id = signed_in.json()["user"]["id"]
    reset = client.post(f"/api/admin/users/{user_id}/password-reset", headers=admin)
    login["password"] = reset.json()["temporary_password"]
    user = client.post("/api/auth/login", json=login).json()["user"]
    assert (user["has_password"], user["must_change_password"]) == (True, True)


# ------------------------------------------------------------------ refused tokens


def public_key_as_secret() -> str:
    """Classic forgery: sign with HS256, using Google's public key as the shared secret. Built by
    hand because PyJWT refuses to do it."""

    def encode(data: bytes) -> str:
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

    header = encode(json.dumps({"alg": "HS256", "typ": "JWT", "kid": "key-1"}).encode())
    message = f"{header}.{credential().split('.')[1]}"
    public_key = GOOGLE_KEY.public_key().public_bytes(
        Encoding.PEM, PublicFormat.SubjectPublicKeyInfo
    )
    return f"{message}.{encode(hmac.digest(public_key, message.encode(), 'sha256'))}"


@pytest.mark.parametrize(
    "token",
    [
        lambda: credential(aud="another-app.apps.googleusercontent.com"),
        lambda: credential(iss="https://evil.example"),
        lambda: credential(iat=1, exp=int(time.time()) - 60),
        lambda: credential(key=OTHER_KEY),
        lambda: credential(kid="unknown"),
        lambda: credential(email=None),
        lambda: credential(sub=None),
        lambda: credential(exp=None),
        lambda: credential(nonce=None),
        lambda: credential(nonce=NONCE),  # must be the hash, not the value itself
        lambda: credential(nonce="é"),
        lambda: credential(email="not-an-email"),
        lambda: credential(sub="s" * 300),
        lambda: "abc.def.ghi",
        public_key_as_secret,
    ],
)
def test_forged_or_foreign_tokens_are_refused(client, token):
    assert result(sign_in(client, token())) == (401, "google_invalid_credential")


def test_a_stolen_token_is_useless_without_the_nonce(client):
    stolen = credential()
    assert client.post(GOOGLE, json={"credential": stolen}).status_code == 422
    guess = sign_in(client, stolen, nonce="x" * 43)
    assert result(guess) == (401, "google_invalid_credential")


def test_unsigned_tokens_are_refused(client):
    assert sign_in(client, credential(key=None, algorithm="none")).status_code in (401, 422)
    header, payload, _ = credential().split(".")
    assert result(sign_in(client, f"{header}.{payload}.AAAA")) == (401, "google_invalid_credential")


@pytest.mark.parametrize("verified", [False, None, "true"])
def test_an_unverified_email_is_refused(client, verified):
    response = sign_in(client, credential(email_verified=verified))
    assert result(response) == (403, "google_email_unverified")


@pytest.mark.parametrize("body", [{}, {"credential": "é.é.é"}, {"credential": "a.b." + "c" * 4096}])
def test_malformed_requests_are_rejected(client, body):
    assert client.post(GOOGLE, json=body).status_code == 422


def test_forged_tokens_are_rate_limited_and_do_not_flood_google(client, keys):
    for _ in range(20):
        assert sign_in(client, credential(kid="unknown")).status_code == 401
    assert keys.downloads == 1
    assert result(sign_in(client)) == (429, "too_many_attempts")


# ------------------------------------------------------------------ Google unavailable


@pytest.mark.parametrize("failure", [PyJWKClientConnectionError("down"), ValueError("not JSON")])
def test_google_down_is_a_clean_error(client, keys, failure):
    keys.failure = failure
    assert result(sign_in(client)) == (503, "google_unreachable")
    keys.failure = None
    assert sign_in(client).status_code == 200


@pytest.mark.parametrize("client_id", [None, ""])
def test_disabled_without_a_client_id(client, monkeypatch, client_id):
    monkeypatch.setattr(get_settings(), "google_client_id", client_id)
    assert result(sign_in(client)) == (503, "google_disabled")
