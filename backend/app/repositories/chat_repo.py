from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ChatKind, ChatMessage


def list_for_attempt(db: Session, attempt_id: int, kind: ChatKind) -> Sequence[ChatMessage]:
    return db.scalars(
        select(ChatMessage)
        .where(ChatMessage.attempt_id == attempt_id, ChatMessage.kind == kind)
        .order_by(ChatMessage.id)
    ).all()


def add(db: Session, message: ChatMessage) -> ChatMessage:
    db.add(message)
    db.flush()
    return message
