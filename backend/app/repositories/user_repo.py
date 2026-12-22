from collections.abc import Sequence

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Attempt, Quiz, User, UserRole

MAX_LISTED_USERS = 500


def get_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.lower()))


def get_by_google_sub(db: Session, google_sub: str) -> User | None:
    return db.scalar(select(User).where(User.google_sub == google_sub))


def add(db: Session, user: User) -> User:
    db.add(user)
    db.flush()
    return user


def search(db: Session, *, text: str | None = None, role: UserRole | None = None) -> Sequence[User]:
    """Users matching a name/email fragment and/or a role, newest first (ORM only, escaped)."""
    statement = select(User)
    if text:
        statement = statement.where(
            or_(
                User.email.icontains(text, autoescape=True),
                User.full_name.icontains(text, autoescape=True),
            )
        )
    if role is not None:
        statement = statement.where(User.role == role)
    return db.scalars(
        statement.order_by(User.created_at.desc(), User.id.desc()).limit(MAX_LISTED_USERS)
    ).all()


def quiz_counts(db: Session, user_ids: Sequence[int]) -> dict[int, int]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(Quiz.owner_id, func.count(Quiz.id))
        .where(Quiz.owner_id.in_(user_ids))
        .group_by(Quiz.owner_id)
    ).all()
    return dict(rows)


def attempt_counts(db: Session, user_ids: Sequence[int]) -> dict[int, int]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(Attempt.student_id, func.count(Attempt.id))
        .where(Attempt.student_id.in_(user_ids))
        .group_by(Attempt.student_id)
    ).all()
    return dict(rows)


def role_counts(db: Session) -> dict[UserRole, int]:
    rows = db.execute(select(User.role, func.count(User.id)).group_by(User.role)).all()
    counts = {role: 0 for role in UserRole}
    for role, count in rows:
        counts[UserRole(role)] = count
    return counts
