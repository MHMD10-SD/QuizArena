from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ChatMessage, ChatRole


def list_for_attempt(db: Session, attempt_id: int) -> Sequence[ChatMessage]:
    return db.scalars(
        select(ChatMessage).where(ChatMessage.attempt_id == attempt_id).order_by(ChatMessage.id)
    ).all()


def count_user_messages(db: Session, attempt_id: int) -> int:
    return db.scalar(
        select(func.count(ChatMessage.id)).where(
            ChatMessage.attempt_id == attempt_id, ChatMessage.role == ChatRole.USER
        )
    )


def add(db: Session, message: ChatMessage) -> ChatMessage:
    db.add(message)
    db.flush()
    return message
