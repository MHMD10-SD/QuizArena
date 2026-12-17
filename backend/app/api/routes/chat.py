from fastapi import APIRouter

from app.api.deps import DbSession, Student
from app.schemas.chat import ChatMessageIn, ChatThreadOut
from app.services import chat_service

router = APIRouter(tags=["Assistant IA"])


@router.get("/attempts/{attempt_id}/chat", response_model=ChatThreadOut)
def get_chat(attempt_id: int, student: Student, db: DbSession):
    """Conversation with the AI tutor about a FINISHED attempt (409 while it is in progress)."""
    return chat_service.get_thread(db, student, attempt_id)


@router.post("/attempts/{attempt_id}/chat", response_model=ChatThreadOut)
def send_chat_message(attempt_id: int, payload: ChatMessageIn, student: Student, db: DbSession):
    """Ask the AI tutor (Claude) about the attempt. Returns the whole updated conversation.

    503 `llm_not_configured` when the server has no ANTHROPIC_API_KEY;
    409 `chat_limit_reached` after CHAT_MAX_USER_MESSAGES questions.
    """
    return chat_service.send_message(db, student, attempt_id, payload)
