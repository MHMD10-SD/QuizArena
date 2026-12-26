"""Verification of the ID tokens that "Continue with Google" brings back.

The browser hands us a token signed by Google. Nothing in it is trusted before every check of
https://developers.google.com/identity/openid-connect/openid-connect#validatinganidtoken passes:
Google's signature, our own client ID as the audience, the issuer, the expiry, the nonce, and a
verified email.
"""

import base64
import hashlib
import hmac
from dataclasses import dataclass
from functools import cache

import jwt
from jwt.exceptions import PyJWKClientConnectionError

from app.core.config import get_settings
from app.core.exceptions import ExternalServiceError, ForbiddenError, UnauthorizedError

CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = ("https://accounts.google.com", "accounts.google.com")
CLOCK_SKEW_SECONDS = 10
MAX_LENGTH = 255  # users.email and users.google_sub


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str  # stable identifier of the Google account (the email can change)
    email: str
    name: str


@cache
def _google_keys() -> jwt.PyJWKClient:
    """Google's public keys, kept in memory. An unknown key ID triggers a new download, at most
    once every 30 s, so forged tokens cannot make us flood Google."""
    return jwt.PyJWKClient(CERTS_URL, lifespan=3600, timeout=5)


def _signing_key(kid: str | None) -> jwt.PyJWK:
    try:
        return _google_keys().get_signing_key(kid or "")
    except (PyJWKClientConnectionError, ValueError) as exc:  # ValueError: answer is not JSON
        raise ExternalServiceError(
            "Google est injoignable pour le moment. Réessayez ou utilisez votre mot de passe.",
            "google_unreachable",
        ) from exc


def _nonce_matches(nonce: str, claim: object) -> bool:
    """Google only ever sees the SHA-256 of the nonce: a stolen token cannot be replayed without
    the original, which stays in the browser that started the sign-in."""
    expected = base64.urlsafe_b64encode(hashlib.sha256(nonce.encode()).digest()).rstrip(b"=")
    return hmac.compare_digest(str(claim).encode(), expected)


def verify_credential(credential: str, nonce: str) -> GoogleIdentity:
    """401 `google_invalid_credential`, 403 `google_email_unverified`, 503 when Google sign-in is
    not configured or Google's keys cannot be downloaded."""
    settings = get_settings()
    if not settings.google_client_id:
        raise ExternalServiceError(
            "La connexion avec Google n'est pas activée sur ce serveur.", "google_disabled"
        )
    try:
        claims = jwt.decode(
            credential,
            _signing_key(jwt.get_unverified_header(credential).get("kid")),
            algorithms=["RS256"],
            audience=settings.google_client_id,
            issuer=ISSUERS,
            leeway=CLOCK_SKEW_SECONDS,
            options={"require": ["exp", "iat", "iss", "aud", "sub", "email", "nonce"]},
        )
    except jwt.PyJWTError as exc:
        raise UnauthorizedError(
            "Connexion avec Google refusée. Réessayez.", "google_invalid_credential"
        ) from exc

    sub, email = str(claims["sub"]), str(claims["email"]).strip().lower()
    well_formed = sub and "@" in email and max(len(sub), len(email)) <= MAX_LENGTH
    if not well_formed or not _nonce_matches(nonce, claims["nonce"]):
        raise UnauthorizedError(
            "Connexion avec Google refusée. Réessayez.", "google_invalid_credential"
        )
    if claims.get("email_verified") is not True:
        raise ForbiddenError(
            "Google n'a pas vérifié l'adresse email de ce compte.", "google_email_unverified"
        )
    return GoogleIdentity(sub=sub, email=email, name=str(claims.get("name") or ""))
