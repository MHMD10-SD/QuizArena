from fastapi import APIRouter, Query

from app.api.deps import Admin, ClientIp, DbSession
from app.models import UserRole
from app.schemas.admin import (
    AdminUserList,
    AdminUserOut,
    AuditEventOut,
    PasswordResetOut,
    RoleChangeIn,
)
from app.services import admin_service, audit_service

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/users", response_model=AdminUserList)
def list_users(
    admin: Admin,
    db: DbSession,
    search: str | None = Query(default=None, max_length=100),
    role: UserRole | None = None,
):
    """All accounts (newest first), filterable by name/email and role. Administrators only."""
    return admin_service.list_users(db, text=search, role=role)


@router.patch("/users/{user_id}/role", response_model=AdminUserOut)
def change_role(user_id: int, payload: RoleChangeIn, admin: Admin, db: DbSession, ip: ClientIp):
    """Make a student a teacher, or a teacher a student. Applies immediately; audited."""
    return admin_service.change_role(db, admin, user_id, payload, ip)


@router.post("/users/{user_id}/password-reset", response_model=PasswordResetOut)
def reset_password(user_id: int, admin: Admin, db: DbSession, ip: ClientIp):
    """Give a student or teacher a temporary password (returned once, never stored in clear).
    They must replace it at their next login. Closes their sessions; audited."""
    return admin_service.reset_password(db, admin, user_id, ip)


@router.get("/audit", response_model=list[AuditEventOut])
def audit_log(admin: Admin, db: DbSession, limit: int = Query(default=50, ge=1, le=200)):
    """Most recent sensitive actions (roles, passwords, quiz deletions), newest first."""
    return audit_service.recent(db, limit)
