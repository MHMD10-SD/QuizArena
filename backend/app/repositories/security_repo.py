from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, joinedload

from app.models import AuditEvent, AuthAttempt

# ------------------------------------------------------------------ authentication attempts


def record_attempt(
    db: Session, kind: str, ip: str, succeeded: bool, now: datetime, email: str | None = None
) -> None:
    db.add(AuthAttempt(kind=kind, email=email, ip=ip, succeeded=succeeded, created_at=now))


def last_success(db: Session, kind: str, email: str) -> datetime | None:
    return db.scalar(
        select(func.max(AuthAttempt.created_at)).where(
            AuthAttempt.kind == kind, AuthAttempt.email == email, AuthAttempt.succeeded.is_(True)
        )
    )


def failures_for_email(db: Session, kind: str, email: str, since: datetime) -> Sequence[datetime]:
    return db.scalars(
        select(AuthAttempt.created_at).where(
            AuthAttempt.kind == kind,
            AuthAttempt.email == email,
            AuthAttempt.succeeded.is_(False),
            AuthAttempt.created_at > since,
        )
    ).all()


def attempts_for_ip(
    db: Session, kind: str, ip: str, since: datetime, *, failures_only: bool
) -> Sequence[datetime]:
    statement = select(AuthAttempt.created_at).where(
        AuthAttempt.kind == kind, AuthAttempt.ip == ip, AuthAttempt.created_at > since
    )
    if failures_only:
        statement = statement.where(AuthAttempt.succeeded.is_(False))
    return db.scalars(statement).all()


def clear_failures(db: Session, kind: str, email: str) -> None:
    db.execute(
        delete(AuthAttempt).where(
            AuthAttempt.kind == kind,
            AuthAttempt.email == email,
            AuthAttempt.succeeded.is_(False),
        )
    )


def purge_attempts(db: Session, before: datetime) -> None:
    db.execute(delete(AuthAttempt).where(AuthAttempt.created_at < before))


# ------------------------------------------------------------------ audit log


def add_event(db: Session, event: AuditEvent) -> AuditEvent:
    db.add(event)
    return event


def recent_events(db: Session, limit: int) -> Sequence[AuditEvent]:
    return db.scalars(
        select(AuditEvent)
        .options(joinedload(AuditEvent.actor), joinedload(AuditEvent.target_user))
        .order_by(AuditEvent.created_at.desc(), AuditEvent.id.desc())
        .limit(limit)
    ).all()
