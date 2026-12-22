from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import and_, case, func, or_, select, union
from sqlalchemy.orm import Session, joinedload

from app.models import Attempt, Conversation, DirectMessage, Quiz, User, UserRole

# ------------------------------------------------------------------ who may talk to whom


def teacher_ids_for_student(db: Session, student_id: int) -> set[int]:
    """Teachers whose quizzes this student can take or has taken."""
    published = select(Quiz.owner_id).where(Quiz.is_published.is_(True))
    attempted = (
        select(Quiz.owner_id)
        .join(Attempt, Attempt.quiz_id == Quiz.id)
        .where(Attempt.student_id == student_id)
    )
    return set(db.scalars(union(published, attempted)).all())


def student_ids_for_teacher(db: Session, teacher_id: int) -> set[int]:
    """Students who have taken a quiz of this teacher."""
    statement = (
        select(Attempt.student_id)
        .join(Quiz, Attempt.quiz_id == Quiz.id)
        .where(Quiz.owner_id == teacher_id)
        .distinct()
    )
    return set(db.scalars(statement).all())


def users_with_role(db: Session, user_ids: set[int], role: UserRole) -> Sequence[User]:
    if not user_ids:
        return []
    return db.scalars(select(User).where(User.id.in_(user_ids), User.role == role)).all()


def has_attempted_quiz(db: Session, student_id: int, quiz_id: int) -> bool:
    statement = select(Attempt.id).where(
        Attempt.student_id == student_id, Attempt.quiz_id == quiz_id
    )
    return db.scalar(statement.limit(1)) is not None


# ------------------------------------------------------------------ conversations


def find_conversation(db: Session, user_a: int, user_b: int) -> Conversation | None:
    return db.scalar(
        select(Conversation).where(
            or_(
                and_(Conversation.student_id == user_a, Conversation.teacher_id == user_b),
                and_(Conversation.student_id == user_b, Conversation.teacher_id == user_a),
            )
        )
    )


def list_conversations(db: Session, user_id: int) -> Sequence[Conversation]:
    return db.scalars(
        select(Conversation)
        .options(joinedload(Conversation.student), joinedload(Conversation.teacher))
        .where(or_(Conversation.student_id == user_id, Conversation.teacher_id == user_id))
    ).all()


def _is_unread_by(user_id: int):
    read_id = case(
        (Conversation.student_id == user_id, Conversation.student_read_id),
        else_=Conversation.teacher_read_id,
    )
    return and_(
        or_(Conversation.student_id == user_id, Conversation.teacher_id == user_id),
        DirectMessage.sender_id != user_id,
        DirectMessage.id > read_id,
    )


def unread_counts(db: Session, user_id: int) -> dict[int, int]:
    """Conversation id -> number of messages this user has not read (one query)."""
    rows = db.execute(
        select(DirectMessage.conversation_id, func.count(DirectMessage.id))
        .join(Conversation, DirectMessage.conversation_id == Conversation.id)
        .where(_is_unread_by(user_id))
        .group_by(DirectMessage.conversation_id)
    ).all()
    return dict(rows)


# ------------------------------------------------------------------ messages


def last_messages(db: Session, conversation_ids: Sequence[int]) -> dict[int, DirectMessage]:
    """Conversation id -> its most recent message (one query)."""
    if not conversation_ids:
        return {}
    latest = (
        select(func.max(DirectMessage.id))
        .where(DirectMessage.conversation_id.in_(conversation_ids))
        .group_by(DirectMessage.conversation_id)
    )
    messages = db.scalars(select(DirectMessage).where(DirectMessage.id.in_(latest))).all()
    return {message.conversation_id: message for message in messages}


def list_messages(
    db: Session, conversation_id: int, *, after: int, limit: int
) -> Sequence[DirectMessage]:
    """The most recent messages with an id above `after`, oldest first."""
    recent = db.scalars(
        select(DirectMessage)
        .options(joinedload(DirectMessage.quiz))
        .where(DirectMessage.conversation_id == conversation_id, DirectMessage.id > after)
        .order_by(DirectMessage.id.desc())
        .limit(limit)
    ).all()
    return list(reversed(recent))


def sent_since(db: Session, sender_id: int, since: datetime) -> Sequence[datetime]:
    return db.scalars(
        select(DirectMessage.created_at).where(
            DirectMessage.sender_id == sender_id, DirectMessage.created_at > since
        )
    ).all()


def add(db: Session, row: Conversation | DirectMessage) -> None:
    db.add(row)
    db.flush()
