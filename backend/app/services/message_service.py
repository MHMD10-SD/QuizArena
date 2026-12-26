"""Private messages between a student and a teacher.

Who may write to whom: a student to the teachers whose quizzes they can take or have taken, a
teacher to the students who have taken one of their quizzes. Once a conversation exists, both can
go on. Anybody else gets the same 404, whether or not the account exists.
"""

from datetime import datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import ensure_utc, utcnow
from app.core.exceptions import NotFoundError, TooManyRequestsError
from app.domain.throttle import Limit, retry_after
from app.models import Conversation, DirectMessage, User, UserRole
from app.repositories import message_repo, quiz_repo, user_repo
from app.schemas.message import (
    ContactOut,
    ConversationOut,
    MessageIn,
    MessageOut,
    ThreadOut,
    UnreadOut,
)

FLOOD_LIMIT = Limit(20, 60)  # messages per minute and per person
MAX_MESSAGES_PER_REQUEST = 200


def _contact(user: User) -> ContactOut:
    return ContactOut(user_id=user.id, name=user.full_name, role=user.role)


def _message_out(message: DirectMessage, me: User, quiz_title: str | None) -> MessageOut:
    return MessageOut(
        id=message.id,
        mine=message.sender_id == me.id,
        content=message.content,
        quiz_title=quiz_title,
        created_at=ensure_utc(message.created_at),
    )


def _allowed_contacts(db: Session, me: User) -> list[User]:
    if me.role is UserRole.STUDENT:
        ids = message_repo.teacher_ids_for_student(db, me.id)
        return list(message_repo.users_with_role(db, ids - {me.id}, UserRole.TEACHER))
    ids = message_repo.student_ids_for_teacher(db, me.id)
    return list(message_repo.users_with_role(db, ids - {me.id}, UserRole.STUDENT))


def _load_contact(db: Session, me: User, user_id: int) -> tuple[User, Conversation | None]:
    other = user_repo.get_by_id(db, user_id)
    if other is not None and other.id != me.id:
        conversation = message_repo.find_conversation(db, me.id, other.id)
        if conversation is not None or any(u.id == other.id for u in _allowed_contacts(db, me)):
            return other, conversation
    raise NotFoundError("Contact introuvable.", "contact_not_found")


# --------------------------------------------------------------------------- use cases


def list_conversations(db: Session, me: User) -> list[ConversationOut]:
    """Every person the user may write to: latest discussions first, then the others by name."""
    conversations = message_repo.list_conversations(db, me.id)
    last = message_repo.last_messages(db, [c.id for c in conversations])
    unread = message_repo.unread_counts(db, me.id)

    started = []
    for conversation in conversations:
        message = last.get(conversation.id)
        other = conversation.teacher if conversation.student_id == me.id else conversation.student
        if message is not None:
            started.append((message.id, other, message, unread.get(conversation.id, 0)))
    started.sort(key=lambda row: row[0], reverse=True)

    known = {other.id for _, other, _, _ in started}
    new = sorted(
        (user for user in _allowed_contacts(db, me) if user.id not in known),
        key=lambda user: (user.full_name.casefold(), user.id),
    )
    return [
        ConversationOut(
            **_contact(other).model_dump(),
            last_message=_message_out(message, me, None),
            unread=count,
        )
        for _, other, message, count in started
    ] + [
        ConversationOut(**_contact(user).model_dump(), last_message=None, unread=0) for user in new
    ]


def count_unread(db: Session, me: User) -> UnreadOut:
    return UnreadOut(count=sum(message_repo.unread_counts(db, me.id).values()))


def get_thread(db: Session, me: User, user_id: int, *, after: int = 0) -> ThreadOut:
    other, conversation = _load_contact(db, me, user_id)
    messages = (
        message_repo.list_messages(db, conversation.id, after=after, limit=MAX_MESSAGES_PER_REQUEST)
        if conversation
        else []
    )
    return ThreadOut(
        contact=_contact(other),
        messages=[_message_out(m, me, m.quiz.title if m.quiz else None) for m in messages],
    )


def mark_read(db: Session, me: User, user_id: int, last_id: int) -> None:
    _other, conversation = _load_contact(db, me, user_id)
    if conversation is None:
        return
    # Never beyond what exists: an id from the future would hide the next messages.
    newest = message_repo.last_messages(db, [conversation.id]).get(conversation.id)
    last_id = min(last_id, newest.id if newest else 0)
    side = "student_read_id" if conversation.student_id == me.id else "teacher_read_id"
    if last_id > getattr(conversation, side):
        setattr(conversation, side, last_id)
        db.commit()


def _check_flood(db: Session, me: User, now: datetime) -> None:
    since = now - timedelta(seconds=FLOOD_LIMIT.window_seconds)
    sent = [ensure_utc(t) for t in message_repo.sent_since(db, me.id, since)]
    wait = retry_after(sent, now, FLOOD_LIMIT)
    if wait is not None:
        raise TooManyRequestsError(
            "Trop de messages envoyés. Patientez un instant.",
            "too_many_messages",
            {"retry_after_seconds": wait},
        )


def _quiz_title(db: Session, quiz_id: int | None, student_id: int, teacher_id: int) -> str | None:
    """The quiz a message is about: one of this teacher's, that this student knows about."""
    if quiz_id is None:
        return None
    quiz = quiz_repo.get(db, quiz_id)
    if (
        quiz is None
        or quiz.owner_id != teacher_id
        or not (quiz.is_published or message_repo.has_attempted_quiz(db, student_id, quiz.id))
    ):
        raise NotFoundError("Quiz introuvable.", "quiz_not_found")
    return quiz.title


def send(
    db: Session, me: User, user_id: int, data: MessageIn, *, now: datetime | None = None
) -> MessageOut:
    now = now or utcnow()
    other, conversation = _load_contact(db, me, user_id)
    _check_flood(db, me, now)
    if conversation is not None:
        student_id, teacher_id = conversation.student_id, conversation.teacher_id
    elif me.role is UserRole.STUDENT:
        student_id, teacher_id = me.id, other.id
    else:
        student_id, teacher_id = other.id, me.id
    title = _quiz_title(db, data.quiz_id, student_id, teacher_id)

    if conversation is None:
        conversation = Conversation(
            student_id=student_id, teacher_id=teacher_id, student_read_id=0, teacher_read_id=0
        )
        try:
            message_repo.add(db, conversation)
        except IntegrityError:  # both wrote their first message at the same moment
            db.rollback()
            conversation = message_repo.find_conversation(db, me.id, other.id)
            if conversation is None:
                raise
    message = DirectMessage(
        conversation_id=conversation.id,
        sender_id=me.id,
        quiz_id=data.quiz_id,
        content=data.content,
        created_at=now,
    )
    message_repo.add(db, message)
    db.commit()
    return _message_out(message, me, title)
