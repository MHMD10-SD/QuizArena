from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models import Attempt, Difficulty, Question, Quiz


def get(db: Session, quiz_id: int) -> Quiz | None:
    return db.scalar(select(Quiz).options(joinedload(Quiz.owner)).where(Quiz.id == quiz_id))


def get_with_questions(db: Session, quiz_id: int) -> Quiz | None:
    return db.scalar(
        select(Quiz)
        .options(
            joinedload(Quiz.owner), selectinload(Quiz.questions).selectinload(Question.choices)
        )
        .where(Quiz.id == quiz_id)
    )


def list_by_owner(db: Session, owner_id: int) -> Sequence[Quiz]:
    return db.scalars(
        select(Quiz)
        .options(joinedload(Quiz.owner))
        .where(Quiz.owner_id == owner_id)
        .order_by(Quiz.created_at.desc(), Quiz.id.desc())
    ).all()


def list_published(db: Session) -> Sequence[Quiz]:
    return db.scalars(
        select(Quiz)
        .options(joinedload(Quiz.owner))
        .where(Quiz.is_published.is_(True))
        .order_by(Quiz.created_at.desc(), Quiz.id.desc())
    ).all()


def difficulty_counts(db: Session, quiz_ids: Sequence[int]) -> dict[int, dict[Difficulty, int]]:
    """Number of questions per difficulty for several quizzes, in ONE grouped query."""
    result: dict[int, dict[Difficulty, int]] = {
        quiz_id: {d: 0 for d in Difficulty} for quiz_id in quiz_ids
    }
    if not quiz_ids:
        return result
    rows = db.execute(
        select(Question.quiz_id, Question.difficulty, func.count(Question.id))
        .where(Question.quiz_id.in_(quiz_ids))
        .group_by(Question.quiz_id, Question.difficulty)
    ).all()
    for quiz_id, difficulty, count in rows:
        result[quiz_id][Difficulty(difficulty)] = count
    return result


def attempt_counts(db: Session, quiz_ids: Sequence[int]) -> dict[int, int]:
    if not quiz_ids:
        return {}
    rows = db.execute(
        select(Attempt.quiz_id, func.count(Attempt.id))
        .where(Attempt.quiz_id.in_(quiz_ids))
        .group_by(Attempt.quiz_id)
    ).all()
    return {quiz_id: count for quiz_id, count in rows}


def attempt_counts_for_student(
    db: Session, quiz_ids: Sequence[int], student_id: int
) -> dict[int, int]:
    if not quiz_ids:
        return {}
    rows = db.execute(
        select(Attempt.quiz_id, func.count(Attempt.id))
        .where(Attempt.quiz_id.in_(quiz_ids), Attempt.student_id == student_id)
        .group_by(Attempt.quiz_id)
    ).all()
    return {quiz_id: count for quiz_id, count in rows}


def list_attempt_ids(db: Session, quiz_id: int) -> Sequence[int]:
    return db.scalars(select(Attempt.id).where(Attempt.quiz_id == quiz_id)).all()


def has_attempts(db: Session, quiz_id: int) -> bool:
    return db.scalar(select(func.count(Attempt.id)).where(Attempt.quiz_id == quiz_id)) > 0


def get_question(db: Session, quiz_id: int, question_id: int) -> Question | None:
    return db.scalar(
        select(Question)
        .options(selectinload(Question.choices))
        .where(Question.id == question_id, Question.quiz_id == quiz_id)
    )


def list_question_texts(db: Session, quiz_id: int) -> Sequence[str]:
    return db.scalars(select(Question.text).where(Question.quiz_id == quiz_id)).all()


def list_questions_by_difficulty(db: Session, quiz_id: int) -> dict[Difficulty, list[Question]]:
    questions = db.scalars(
        select(Question)
        .options(selectinload(Question.choices))
        .where(Question.quiz_id == quiz_id)
        .order_by(Question.id)
    ).all()
    pool: dict[Difficulty, list[Question]] = {d: [] for d in Difficulty}
    for question in questions:
        pool[question.difficulty].append(question)
    return pool
