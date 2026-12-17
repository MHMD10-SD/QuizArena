from datetime import datetime

from sqlalchemy import ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, created_at_column, enum_column
from app.models.enums import ChatRole


class ChatMessage(Base):
    """One message of the conversation between a student and the AI tutor about an attempt."""

    __tablename__ = "chat_messages"
    __table_args__ = (Index("ix_chat_messages_attempt_id_id", "attempt_id", "id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("attempts.id", ondelete="CASCADE"))
    role: Mapped[ChatRole] = enum_column(ChatRole, nullable=False)
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = created_at_column()
