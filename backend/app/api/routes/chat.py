from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession, Student
from app.schemas.chat import ChatMessageIn, ChatThreadOut, HelpMessageIn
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


@router.get("/attempts/{attempt_id}/help", response_model=ChatThreadOut)
def get_help(attempt_id: int, user: CurrentUser, db: DbSession):
    """What the student asked the AI DURING the quiz (the student, or the quiz's teacher)."""
    return chat_service.get_help_thread(db, user, attempt_id)


@router.post("/attempts/{attempt_id}/help", response_model=ChatThreadOut)
def ask_for_help(attempt_id: int, payload: HelpMessageIn, student: Student, db: DbSession):
    """Ask the AI to explain the wording of a question of a RUNNING attempt. It never gives the
    answer. 409 `help_disabled` unless the teacher allowed it, `chat_limit_reached` after
    HELP_MAX_MESSAGES questions."""
    return chat_service.send_help_message(db, student, attempt_id, payload)
