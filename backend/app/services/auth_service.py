"""Sign-up, login (with brute-force protection), tokens and server-side logout."""

from datetime import datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import ensure_utc, utcnow
from app.core.config import get_settings
from app.core.exceptions import ConflictError, TooManyRequestsError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password
from app.domain.throttle import Limit, retry_after
from app.models import User, UserRole
from app.models.security import LOGIN, REGISTER
from app.repositories import security_repo, user_repo
from app.schemas.auth import RegisterRequest, TokenResponse, UserOut

# Used to spend the same bcrypt time whether or not the email exists (no user enumeration by timing).
_DUMMY_HASH = hash_password("timing-attack-protection-0")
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
        verify_password(password, _DUMMY_HASH)
        valid = False
    else:
        valid = verify_password(password, user.hashed_password)

    security_repo.record_attempt(db, LOGIN, ip, valid, now, email=email)
    security_repo.purge_attempts(db, now - ATTEMPT_RETENTION)
    db.commit()
    if not valid:
        raise UnauthorizedError("Email ou mot de passe incorrect.", "invalid_credentials")
    return user


def issue_token(user: User) -> TokenResponse:
    token, expires_in = create_access_token(user.id, user.role.value, user.token_version)
    return TokenResponse(
        access_token=token, expires_in=expires_in, user=UserOut.model_validate(user)
    )


def logout(db: Session, user: User) -> None:
    """Server-side logout: every token issued so far for this user stops working."""
    user.token_version += 1
    db.commit()
