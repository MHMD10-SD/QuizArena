from datetime import datetime

from sqlalchemy import ForeignKey, Index, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, created_at_column, enum_column
from app.models.enums import ChatKind, ChatRole


class ChatMessage(Base):
    """One message between a student and the AI about an attempt, during or after the quiz."""

    __tablename__ = "chat_messages"
    __table_args__ = (Index("ix_chat_messages_attempt_id_id", "attempt_id", "id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"))
    kind: Mapped[ChatKind] = enum_column(
        ChatKind, nullable=False, default=ChatKind.REVIEW, server_default="review"
    )
    # HELP only: the question that was on the student's screen.
    question_position: Mapped[int | None] = mapped_column(Integer, nullable=True)
    role: Mapped[ChatRole] = enum_column(ChatRole, nullable=False)
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = created_at_column()
