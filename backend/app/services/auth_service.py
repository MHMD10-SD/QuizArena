"""Sign-up, login (with brute-force protection), tokens, server-side logout and profile."""

from datetime import datetime, timedelta
from functools import cache

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import ensure_utc, utcnow
from app.core.config import get_settings
from app.core.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    TooManyRequestsError,
    UnauthorizedError,
)
from app.core.security import create_access_token, hash_password, verify_password
from app.domain.passwords import contains_personal_info
from app.domain.session import can_renew
from app.domain.throttle import Limit, retry_after
from app.models import User, UserRole
from app.models.security import LOGIN, REGISTER
from app.repositories import attempt_repo, security_repo, user_repo
from app.schemas.auth import (
    PasswordChange,
    ProfileUpdate,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from app.services import audit_service


@cache
def _dummy_hash() -> str:
    """Used to spend the same bcrypt time whether or not the email exists (no user
    enumeration by timing). Computed on first use, not at import: faster cold starts."""
    return hash_password("timing-attack-protection-0")


ATTEMPT_RETENTION = timedelta(hours=24)


def _too_many(seconds: int) -> TooManyRequestsError:
    minutes = max(1, -(-seconds // 60))
    return TooManyRequestsError(
        f"Trop de tentatives. Réessayez dans {minutes} minute(s).",
        "too_many_attempts",
        {"retry_after_seconds": seconds, "minutes": minutes},
    )


def _check_login_limits(db: Session, email: str, ip: str, now: datetime) -> None:
    settings = get_settings()
    window_start = now - timedelta(seconds=settings.login_window_seconds)

    # Per account: failures since the last successful login, inside the window.
    since = window_start
    success = security_repo.last_success(db, LOGIN, email)
    if success is not None:
        since = max(since, ensure_utc(success))
    waits = [
        retry_after(
            [ensure_utc(t) for t in security_repo.failures_for_email(db, LOGIN, email, since)],
            now,
            Limit(settings.login_max_failures_per_email, settings.login_window_seconds),
        ),
        # Per network address: stops one attacker from trying many accounts.
        retry_after(
            [
                ensure_utc(t)
                for t in security_repo.attempts_for_ip(
                    db, LOGIN, ip, window_start, failures_only=True
                )
            ],
            now,
            Limit(settings.login_max_failures_per_ip, settings.login_window_seconds),
        ),
    ]
    blocked = [wait for wait in waits if wait is not None]
    if blocked:
        raise _too_many(max(blocked))


def register(db: Session, data: RegisterRequest, ip: str, *, now: datetime | None = None) -> User:
    settings = get_settings()
    now = now or utcnow()
    recent = security_repo.attempts_for_ip(
        db,
        REGISTER,
        ip,
        now - timedelta(seconds=settings.register_window_seconds),
        failures_only=False,
    )
    wait = retry_after(
        [ensure_utc(t) for t in recent],
        now,
        Limit(settings.register_max_per_ip, settings.register_window_seconds),
    )
    if wait is not None:
        raise _too_many(wait)

    if user_repo.get_by_email(db, data.email) is not None:
        raise ConflictError("Un compte existe déjà avec cet email.", "email_taken")
    user = User(
        email=data.email,
        full_name=data.full_name,
        hashed_password=hash_password(data.password),
        role=UserRole.STUDENT,  # teachers are promoted by an administrator
    )
    user_repo.add(db, user)
    security_repo.record_attempt(db, REGISTER, ip, True, now, email=data.email)
    try:
        db.commit()
    except IntegrityError as exc:  # two simultaneous registrations with the same email
        db.rollback()
        raise ConflictError("Un compte existe déjà avec cet email.", "email_taken") from exc
    return user


def authenticate(
    db: Session, email: str, password: str, ip: str, *, now: datetime | None = None
) -> User:
    now = now or utcnow()
    _check_login_limits(db, email, ip, now)  # before the password check: no oracle while locked

    user = user_repo.get_by_email(db, email)
    if user is None:
        verify_password(password, _dummy_hash())
        valid = False
    else:
        valid = verify_password(password, user.hashed_password)

    security_repo.record_attempt(db, LOGIN, ip, valid, now, email=email)
    security_repo.purge_attempts(db, now - ATTEMPT_RETENTION)
    db.commit()
    if not valid:
        raise UnauthorizedError("Email ou mot de passe incorrect.", "invalid_credentials")
    return user


def issue_token(user: User, started_at: datetime | None = None) -> TokenResponse:
    token, expires_in = create_access_token(
        user.id, user.role.value, user.token_version, started_at
    )
    return TokenResponse(
        access_token=token, expires_in=expires_in, user=UserOut.model_validate(user)
    )


def renew_session(
    db: Session, user: User, started_at: datetime, *, now: datetime | None = None
) -> TokenResponse:
    """A fresh token for a session in use (domain/session.py). The caller's token has already been
    checked, so a logout or a password change still ends the session at once."""
    settings = get_settings()
    now = now or utcnow()
    cutoff = now - timedelta(seconds=settings.network_margin_seconds)
    if not can_renew(
        started_at=started_at,
        now=now,
        max_hours=settings.session_max_hours,
        attempt_running=attempt_repo.has_running(db, user.id, cutoff),
    ):
        raise ForbiddenError(
            "Votre session a atteint sa durée maximale : reconnectez-vous.",
            "session_limit_reached",
        )
    return issue_token(user, started_at)


def logout(db: Session, user: User) -> None:
    """Server-side logout: every token issued so far for this user stops working."""
    user.token_version += 1
    db.commit()


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    user.full_name = data.full_name
    db.commit()
    return user


def change_password(
    db: Session, user: User, data: PasswordChange, ip: str, *, now: datetime | None = None
) -> User:
    """Requires the current password, so a stolen token alone cannot take over the account.
    Wrong guesses count as failed logins (same lockout). On success every other session is
    signed out (token_version) and the caller issues a fresh token for this one."""
    now = now or utcnow()
    _check_login_limits(db, user.email, ip, now)
    valid = verify_password(data.current_password, user.hashed_password)
    security_repo.record_attempt(db, LOGIN, ip, valid, now, email=user.email)
    if not valid:
        db.commit()
        raise BadRequestError("Mot de passe actuel incorrect.", "invalid_current_password")
    if verify_password(data.new_password, user.hashed_password):
        db.commit()
        raise BadRequestError(
            "Le nouveau mot de passe doit être différent de l'actuel.", "password_unchanged"
        )
    if contains_personal_info(data.new_password, user.email, user.full_name):
        db.commit()
        raise BadRequestError(
            "Le mot de passe ne doit pas contenir votre nom ni votre email.",
            "password_contains_personal_info",
        )
    user.hashed_password = hash_password(data.new_password)
    user.must_change_password = False
    user.token_version += 1
    audit_service.record(db, user, audit_service.PASSWORD_CHANGED, target=user, ip=ip)
    db.commit()
    return user
