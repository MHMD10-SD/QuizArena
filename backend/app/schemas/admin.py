from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.models.enums import UserRole


class AdminUserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: UserRole
    created_at: datetime
    quiz_count: int  # quizzes owned (teachers)
    attempt_count: int  # quizzes taken (students)
    must_change_password: bool  # still on a temporary password


class RoleCounts(BaseModel):
    student: int
    teacher: int
    admin: int


class AdminUserList(BaseModel):
    users: list[AdminUserOut]
    counts: RoleCounts  # over all accounts, whatever the filters


class AuditEventOut(BaseModel):
    id: int
    action: str  # role_changed | quiz_deleted | password_changed | password_reset
    actor_name: str | None  # None once the account is deleted
    actor_email: str | None
    target_name: str | None
    target_email: str | None
    details: dict[str, Any]
    ip: str | None
    created_at: datetime


class PasswordResetOut(BaseModel):
    """Shown once to the administrator: only its bcrypt hash is stored."""

    user: AdminUserOut
    temporary_password: str


class RoleChangeIn(BaseModel):
    """Only student <-> teacher can be set through the API; administrators are made with
    `python -m scripts.make_admin`."""

    model_config = ConfigDict(extra="forbid")

    role: Literal["student", "teacher"]
