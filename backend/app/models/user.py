from datetime import datetime

from sqlalchemy import Boolean, Integer, String, false
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, created_at_column, enum_column
from app.models.enums import UserRole


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[UserRole] = enum_column(UserRole, nullable=False, index=True)
    # Copied into every JWT ("ver"); bumping it (logout) revokes all tokens issued before.
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    # Set when an administrator resets the password: only the profile stays reachable until the
    # user has replaced the temporary password (api/deps.py).
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=false()
    )
    created_at: Mapped[datetime] = created_at_column()

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return f"<User id={self.id} email={self.email!r} role={self.role}>"
