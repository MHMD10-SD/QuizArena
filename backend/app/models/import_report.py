from datetime import datetime

from sqlalchemy import JSON, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, created_at_column, enum_column
from app.models.enums import ImportSource


class ImportReport(Base):
    """Result of a bulk import: how many rows were accepted, and why the others were rejected."""

    __tablename__ = "import_reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    quiz_id: Mapped[int] = mapped_column(ForeignKey("quizzes.id", ondelete="CASCADE"), index=True)
    created_by_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    source: Mapped[ImportSource] = enum_column(ImportSource, nullable=False)
    filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    total_rows: Mapped[int] = mapped_column(Integer, default=0)
    imported_count: Mapped[int] = mapped_column(Integer, default=0)
    rejected_count: Mapped[int] = mapped_column(Integer, default=0)
    # List of {"line": int, "reason": str, "content": str}
    rejected_rows: Mapped[list[dict]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = created_at_column()
