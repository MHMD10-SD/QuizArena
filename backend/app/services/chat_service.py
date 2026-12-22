"""Conversations with the AI (Claude) about an attempt. Two of them, never mixed:

- REVIEW, once the correct answers are visible: the tutor knows them and explains everything;
- HELP, while the quiz is running and if the teacher allows it: explains the wording only
  (domain/exam_help.py). The teacher can read it.
"""

from collections.abc import Callable
from datetime import datetime

from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnprocessableError,
)
from app.domain.exam_help import REFUSALS, QuizRules, build_help_prompt, reveals_a_choice
from app.domain.tutor import Turn, build_system_prompt, trim_history
from app.models import Attempt, AttemptStatus, ChatKind, ChatMessage, ChatRole, User, UserRole
from app.repositories import attempt_repo, chat_repo
from app.schemas.chat import ChatMessageIn, ChatMessageOut, ChatThreadOut, HelpMessageIn
from app.services import llm_client
from app.services.attempt_service import (
    _ensure_in_progress,
    _load_for_student,
    _reject_if_late,
    build_result,
    correction_status,
    expire_if_overdue,
)

# --------------------------------------------------------------------------- shared


def _limit(kind: ChatKind) -> int:
    settings = get_settings()
    return settings.help_max_messages if kind is ChatKind.HELP else settings.chat_max_user_messages


def _thread(db: Session, attempt: Attempt, kind: ChatKind) -> ChatThreadOut:
    messages = chat_repo.list_for_attempt(db, attempt.id, kind)
    used = sum(1 for message in messages if message.role is ChatRole.USER)
    return ChatThreadOut(
        attempt_id=attempt.id,
        enabled=get_settings().llm_enabled,
        remaining_messages=max(0, _limit(kind) - used),
        max_messages=_limit(kind),
        messages=[ChatMessageOut.model_validate(message) for message in messages],
    )


def _ask(
    db: Session,
    attempt: Attempt,
    kind: ChatKind,
    text: str,
    system: str,
    *,
    question_position: int | None = None,
    timeout: float | None = None,
    review: Callable[[str], str] = lambda reply: reply,
) -> ChatThreadOut:
    """Send one message to the model and store the exchange. `review` may replace the reply."""
    history = chat_repo.list_for_attempt(db, attempt.id, kind)
    if sum(1 for message in history if message.role is ChatRole.USER) >= _limit(kind):
        raise ConflictError(
            "Vous avez atteint le nombre maximal de messages pour cette tentative.",
            "chat_limit_reached",
            {"max": _limit(kind)},
        )
    turns = trim_history(
        [
            *(Turn(role=message.role.value, content=message.content) for message in history),
            Turn(role="user", content=text),
        ],
        get_settings().chat_history_messages,
    )

    # Stored before the call, so that messages sent in parallel count too. The commit also gives
    # the database connection back: a slow answer must not keep other students from saving theirs.
    question = ChatMessage(
        attempt_id=attempt.id,
        kind=kind,
        role=ChatRole.USER,
        content=text,
        question_position=question_position,
    )
    chat_repo.add(db, question)
    db.commit()
    try:
        reply = review(llm_client.generate_reply(system, turns, timeout=timeout))
    except Exception:
        db.delete(question)  # a failed message does not count against the limit
        db.commit()
        raise
    chat_repo.add(
        db,
        ChatMessage(
            attempt_id=attempt.id,
            kind=kind,
            role=ChatRole.ASSISTANT,
            content=reply,
            question_position=question_position,
        ),
    )
    db.commit()
    return _thread(db, attempt, kind)


# --------------------------------------------------------------------------- after the quiz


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


def get_thread(db: Session, student: User, attempt_id: int, *, now: datetime | None = None):
    attempt = _load_finished_attempt(db, student, attempt_id, now or utcnow())
    return _thread(db, attempt, ChatKind.REVIEW)


def send_message(
    db: Session,
    student: User,
    attempt_id: int,
    payload: ChatMessageIn,
    *,
    now: datetime | None = None,
) -> ChatThreadOut:
    attempt = _load_finished_attempt(db, student, attempt_id, now or utcnow())
    system = build_system_prompt(build_result(attempt), payload.language)
    return _ask(db, attempt, ChatKind.REVIEW, payload.message, system)


# --------------------------------------------------------------------------- during the quiz


def get_help_thread(db: Session, user: User, attempt_id: int) -> ChatThreadOut:
    """For the student who took the quiz, and for the teacher who owns it."""
    attempt = attempt_repo.get_full(db, attempt_id)
    if attempt is None:
        raise NotFoundError("Tentative introuvable.", "attempt_not_found")
    is_student_owner = user.role is UserRole.STUDENT and attempt.student_id == user.id
    is_quiz_owner = user.role is UserRole.TEACHER and attempt.quiz.owner_id == user.id
    if not (is_student_owner or is_quiz_owner):
        raise ForbiddenError("Vous n'avez pas accès à cette tentative.", "not_attempt_owner")
    return _thread(db, attempt, ChatKind.HELP)


def send_help_message(
    db: Session,
    student: User,
    attempt_id: int,
    payload: HelpMessageIn,
    *,
    now: datetime | None = None,
) -> ChatThreadOut:
    # Locked until the message is stored: the limit holds even for simultaneous requests.
    attempt = _load_for_student(db, student, attempt_id, for_update=True)
    _ensure_in_progress(attempt)
    _reject_if_late(db, attempt, now or utcnow())
    quiz = attempt.quiz
    if not quiz.help_enabled:
        raise ConflictError(
            "L'enseignant n'autorise pas l'assistant pendant ce quiz.", "help_disabled"
        )
    item = next((i for i in attempt.items if i.question_id == payload.question_id), None)
    if item is None:
        raise UnprocessableError(
            "Cette question ne fait pas partie de la tentative.", "invalid_question"
        )

    question = item.question
    choices = [choice.text for choice in question.choices]
    rules = QuizRules(
        title=quiz.title,
        duration_seconds=quiz.duration_seconds,
        points_correct=float(quiz.points_correct),
        penalty_wrong=float(quiz.penalty_wrong),
        question_count=len(attempt.items),
    )

    def review(reply: str) -> str:
        blocked = reveals_a_choice(reply, question.text, choices)
        return REFUSALS[payload.language] if blocked else reply

    return _ask(
        db,
        attempt,
        ChatKind.HELP,
        payload.message,
        build_help_prompt(rules, item.position, question.text, payload.language),
        question_position=item.position,
        timeout=get_settings().help_timeout_seconds,
        review=review,
    )
