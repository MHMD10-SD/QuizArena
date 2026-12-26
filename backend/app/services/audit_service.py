"""Audit trail of sensitive actions. Events are added to the caller's transaction, so an
action and its audit entry are committed (or rolled back) together."""

from typing import Any

from sqlalchemy.orm import Session

from app.models import AuditEvent, User
from app.repositories import security_repo
from app.schemas.admin import AuditEventOut

ROLE_CHANGED = "role_changed"
QUIZ_DELETED = "quiz_deleted"
PASSWORD_CHANGED = "password_changed"  # noqa: S105 - audit action name, not a secret
GOOGLE_LINKED = "google_linked"
PASSWORD_RESET = "password_reset"  # noqa: S105 - audit action name, not a secret


def record(
    db: Session,
    actor: User | None,
    action: str,
    *,
    target: User | None = None,
    details: dict[str, Any] | None = None,
    ip: str | None = None,
) -> None:
    security_repo.add_event(
        db,
        AuditEvent(
            actor_id=actor.id if actor else None,
            action=action,
            target_user_id=target.id if target else None,
            details=details or {},
            ip=ip,
        ),
    )


def recent(db: Session, limit: int) -> list[AuditEventOut]:
    return [
        AuditEventOut(
            id=event.id,
            action=event.action,
            actor_name=event.actor.full_name if event.actor else None,
            actor_email=event.actor.email if event.actor else None,
            target_name=event.target_user.full_name if event.target_user else None,
            target_email=event.target_user.email if event.target_user else None,
            details=event.details or {},
            ip=event.ip,
            created_at=event.created_at,
        )
        for event in security_repo.recent_events(db, limit)
    ]
