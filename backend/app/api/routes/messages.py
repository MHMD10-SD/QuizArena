from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.api.deps import DbSession, Participant
from app.schemas.message import (
    ConversationOut,
    MessageIn,
    MessageOut,
    ReadIn,
    ThreadOut,
    UnreadOut,
)
from app.services import message_service

router = APIRouter(prefix="/messages", tags=["Messagerie"])


@router.get("", response_model=list[ConversationOut])
def list_conversations(user: Participant, db: DbSession):
    """The teachers (for a student) or students (for a teacher) the user may write to."""
    return message_service.list_conversations(db, user)


@router.get("/unread", response_model=UnreadOut)
def count_unread(user: Participant, db: DbSession):
    return message_service.count_unread(db, user)


@router.get("/{user_id}", response_model=ThreadOut)
def get_thread(
    user_id: int, user: Participant, db: DbSession, after: Annotated[int, Query(ge=0)] = 0
):
    """Messages exchanged with this person, oldest first. `after`: only the ones after this id.
    404 `contact_not_found` when the user may not write to them."""
    return message_service.get_thread(db, user, user_id, after=after)


@router.post("/{user_id}", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def send_message(user_id: int, data: MessageIn, user: Participant, db: DbSession):
    """429 `too_many_messages` beyond 20 messages per minute."""
    return message_service.send(db, user, user_id, data)


@router.put("/{user_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_read(user_id: int, data: ReadIn, user: Participant, db: DbSession):
    message_service.mark_read(db, user, user_id, data.last_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
