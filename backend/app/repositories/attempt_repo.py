from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import Row, case, func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models import Attempt, AttemptQuestion, AttemptStatus, Question, Quiz

_FULL_LOAD = (
    joinedload(Attempt.quiz).joinedload(Quiz.owner),
    joinedload(Attempt.student),
    selectinload(Attempt.items)
    .selectinload(AttemptQuestion.question)
    .selectinload(Question.choices),
)


def get_full(db: Session, attempt_id: int, *, for_update: bool = False) -> Attempt | None:
    """Attempt with quiz, student, items, questions and choices (no N+1).

    for_update=True takes a row lock on PostgreSQL (SELECT ... FOR UPDATE) so two concurrent
    submissions of the same attempt are serialised.
    """
    if for_update:
        # Plain single-table lock first (no joins), then load the graph.
        locked = db.scalar(select(Attempt.id).where(Attempt.id == attempt_id).with_for_update())
        if locked is None:
            return None
    # populate_existing: always reflect the database state, even for objects already in the session.
    statement = (
        select(Attempt)
        .options(*_FULL_LOAD)
        .where(Attempt.id == attempt_id)
        .execution_options(populate_existing=True)
    )
    return db.execute(statement).unique().scalar_one_or_none()


def find_in_progress(db: Session, quiz_id: int, student_id: int) -> Attempt | None:
    return db.scalar(
        select(Attempt).where(
            Attempt.quiz_id == quiz_id,
            Attempt.student_id == student_id,
            Attempt.status == AttemptStatus.IN_PROGRESS,
        )
    )


def has_running(db: Session, student_id: int, cutoff: datetime) -> bool:
    """Is the student taking any quiz whose time is not over? (`cutoff` = now - network margin)"""
    statement = select(Attempt.id).where(
        Attempt.student_id == student_id,
        Attempt.status == AttemptStatus.IN_PROGRESS,
        Attempt.deadline_at >= cutoff,
    )
    return db.scalar(statement.limit(1)) is not None


def count_for_student(db: Session, quiz_id: int, student_id: int) -> int:
    return db.scalar(
        select(func.count(Attempt.id)).where(
            Attempt.quiz_id == quiz_id, Attempt.student_id == student_id
        )
    )


def list_for_student(db: Session, student_id: int) -> Sequence[Attempt]:
    return db.scalars(
        select(Attempt)
        .options(joinedload(Attempt.quiz), joinedload(Attempt.student))
        .where(Attempt.student_id == student_id)
        .order_by(Attempt.started_at.desc(), Attempt.id.desc())
    ).all()


def list_for_quiz(db: Session, quiz_id: int, *, with_items: bool = False) -> Sequence[Attempt]:
    options = [joinedload(Attempt.quiz), joinedload(Attempt.student)]
    if with_items:
        options.append(selectinload(Attempt.items).selectinload(AttemptQuestion.question))
    return (
        db.execute(
            select(Attempt)
            .options(*options)
            .where(Attempt.quiz_id == quiz_id)
            .order_by(Attempt.started_at.desc(), Attempt.id.desc())
        )
        .unique()
        .scalars()
        .all()
    )


def list_overdue_ids(
    db: Session,
    cutoff: datetime,
    *,
    quiz_id: int | None = None,
    student_id: int | None = None,
    owner_id: int | None = None,
) -> Sequence[int]:
    """In-progress attempts whose deadline is before `cutoff` (= now - network margin)."""
    statement = select(Attempt.id).where(
        Attempt.status == AttemptStatus.IN_PROGRESS, Attempt.deadline_at < cutoff
    )
    if quiz_id is not None:
        statement = statement.where(Attempt.quiz_id == quiz_id)
    if student_id is not None:
        statement = statement.where(Attempt.student_id == student_id)
    if owner_id is not None:
        statement = statement.join(Quiz).where(Quiz.owner_id == owner_id)
    return db.scalars(statement).all()


# ------------------------------------------------------------------ teacher's dashboard

# A negative score (penalties) counts as 0 %, as on the result page.
_RATIO = case((Attempt.score > 0, Attempt.score / Attempt.max_score), else_=0)
_FINISHED_AT = func.coalesce(Attempt.submitted_at, Attempt.deadline_at)


def _of_teacher(statement, owner_id: int):
    return statement.join(Quiz, Attempt.quiz_id == Quiz.id).where(Quiz.owner_id == owner_id)


def overview_totals(db: Session, owner_id: int) -> Row:
    """(students, finished attempts, average ratio) over all the quizzes of a teacher."""
    statement = select(
        func.count(func.distinct(Attempt.student_id)),
        func.count(Attempt.score),
        func.avg(case((Attempt.score.is_not(None), _RATIO))),
    )
    return db.execute(_of_teacher(statement, owner_id)).one()


def overview_by_quiz(db: Session, owner_id: int) -> Sequence[Row]:
    """(quiz id, students, average ratio) for each quiz with attempts, in one query."""
    statement = select(
        Attempt.quiz_id,
        func.count(func.distinct(Attempt.student_id)),
        func.avg(case((Attempt.score.is_not(None), _RATIO))),
    ).group_by(Attempt.quiz_id)
    return db.execute(_of_teacher(statement, owner_id)).all()


def recent_finished(db: Session, owner_id: int, limit: int) -> Sequence[Attempt]:
    statement = (
        select(Attempt)
        .options(joinedload(Attempt.quiz), joinedload(Attempt.student))
        .where(Attempt.score.is_not(None))
        .order_by(_FINISHED_AT.desc(), Attempt.id.desc())
        .limit(limit)
    )
    return db.scalars(_of_teacher(statement, owner_id)).all()
