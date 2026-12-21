"""Students discuss a finished attempt with the AI tutor (Claude)."""

from datetime import datetime

from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.exceptions import ConflictError
from app.domain.tutor import Turn, build_system_prompt, trim_history
from app.models import Attempt, AttemptStatus, ChatMessage, ChatRole, User
from app.repositories import chat_repo
from app.schemas.chat import ChatMessageIn, ChatMessageOut, ChatThreadOut
from app.services import llm_client
from app.services.attempt_service import (
    _load_for_student,
    build_result,
    correction_status,
    expire_if_overdue,
)


def _load_finished_attempt(db: Session, student: User, attempt_id: int, now: datetime) -> Attempt:
    """Only the student who owns the attempt can chat, once it is finished and its correct
    answers are visible: the tutor knows them, so it must not help during the quiz nor before
    the last attempt."""
    attempt = _load_for_student(db, student, attempt_id)
    if expire_if_overdue(attempt, now):
        db.commit()
    if attempt.status is AttemptStatus.IN_PROGRESS:
        raise ConflictError(
            "La discussion avec l'assistant IA s'ouvre après la soumission du quiz.",
            "attempt_in_progress",
        )
    unlocked, _left = correction_status(db, attempt, now)
    if not unlocked:
        raise ConflictError(
            "L'assistant IA s'ouvre après votre dernière tentative, ou quand le quiz est fermé.",
            "correction_locked",
        )
    return attempt


def _thread(db: Session, attempt: Attempt) -> ChatThreadOut:
    settings = get_settings()
    messages = chat_repo.list_for_attempt(db, attempt.id)
    used = sum(1 for message in messages if message.role is ChatRole.USER)
    return ChatThreadOut(
        attempt_id=attempt.id,
        enabled=settings.llm_enabled,
        remaining_messages=max(0, settings.chat_max_user_messages - used),
        max_messages=settings.chat_max_user_messages,
        messages=[ChatMessageOut.model_validate(message) for message in messages],
    )


def get_thread(db: Session, student: User, attempt_id: int, *, now: datetime | None = None):
    attempt = _load_finished_attempt(db, student, attempt_id, now or utcnow())
    return _thread(db, attempt)


def send_message(
    db: Session,
    student: User,
    attempt_id: int,
    payload: ChatMessageIn,
    *,
    now: datetime | None = None,
) -> ChatThreadOut:
    settings = get_settings()
    attempt = _load_finished_attempt(db, student, attempt_id, now or utcnow())

    if chat_repo.count_user_messages(db, attempt.id) >= settings.chat_max_user_messages:
        raise ConflictError(
            "Vous avez atteint le nombre maximal de messages pour cette tentative.",
            "chat_limit_reached",
            {"max": settings.chat_max_user_messages},
        )

    history = [
        Turn(role=message.role.value, content=message.content)
        for message in chat_repo.list_for_attempt(db, attempt.id)
    ]
    turns = trim_history(
        [*history, Turn(role="user", content=payload.message)], settings.chat_history_messages
    )
    system = build_system_prompt(build_result(attempt), payload.language)

    # The API call happens before anything is written: if it fails, nothing is stored
    # and the student's message does not count against the limit.
    reply = llm_client.generate_reply(system, turns)

    chat_repo.add(
        db, ChatMessage(attempt_id=attempt.id, role=ChatRole.USER, content=payload.message)
    )
    chat_repo.add(db, ChatMessage(attempt_id=attempt.id, role=ChatRole.ASSISTANT, content=reply))
    db.commit()
    return _thread(db, attempt)
