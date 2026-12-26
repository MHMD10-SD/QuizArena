"""Quiz and question management (teachers) and quiz catalogue (students)."""

import random
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.domain.import_parser import dedupe_key
from app.domain.selection import find_shortages, questions_per_attempt, uses_random_draw
from app.models import Choice, Difficulty, Question, QuestionSource, Quiz, User, UserRole
from app.repositories import quiz_repo
from app.schemas.quiz import (
    DifficultyCounts,
    QuestionIn,
    QuestionOut,
    QuizCreate,
    QuizDuplicate,
    QuizOut,
    QuizUpdate,
)
from app.services import audit_service

# Once a student has started the quiz, these fields are frozen so every attempt is graded
# with the same rules (fair leaderboard).
LOCKED_WHEN_ATTEMPTED = (
    "duration_seconds",
    "points_correct",
    "penalty_wrong",
    "easy_count",
    "medium_count",
    "hard_count",
)

# What a duplicate keeps. Its title comes from the teacher, and it always starts as a draft.
COPIED_SETTINGS = ("description", "max_attempts", "help_enabled", *LOCKED_WHEN_ATTEMPTED)

_id_rng = random.SystemRandom()

_DIFFICULTY_FR = {
    Difficulty.EASY: "facile",
    Difficulty.MEDIUM: "moyen",
    Difficulty.HARD: "difficile",
}


# --------------------------------------------------------------------------- helpers


def _to_out(
    quiz: Quiz,
    pool: dict[Difficulty, int],
    has_attempts: bool,
    attempts_used: int | None = None,
) -> QuizOut:
    per_attempt = questions_per_attempt(pool, quiz.selection_counts())
    return QuizOut(
        id=quiz.id,
        title=quiz.title,
        description=quiz.description,
        duration_seconds=quiz.duration_seconds,
        points_correct=float(quiz.points_correct),
        penalty_wrong=float(quiz.penalty_wrong),
        easy_count=quiz.easy_count,
        medium_count=quiz.medium_count,
        hard_count=quiz.hard_count,
        max_attempts=quiz.max_attempts,
        help_enabled=quiz.help_enabled,
        ai_available=get_settings().llm_enabled,
        is_published=quiz.is_published,
        owner_id=quiz.owner_id,
        owner_name=quiz.owner.full_name,
        question_count=sum(pool.values()),
        questions_by_difficulty=DifficultyCounts(
            easy=pool[Difficulty.EASY], medium=pool[Difficulty.MEDIUM], hard=pool[Difficulty.HARD]
        ),
        questions_per_attempt=per_attempt,
        max_score=float(Decimal(quiz.points_correct) * per_attempt),
        has_attempts=has_attempts,
        attempts_used=attempts_used,
        created_at=quiz.created_at,
        updated_at=quiz.updated_at,
    )


def _serialize(db: Session, quiz: Quiz, user: User) -> QuizOut:
    pool = quiz_repo.difficulty_counts(db, [quiz.id])[quiz.id]
    has_attempts = quiz_repo.has_attempts(db, quiz.id)
    used = None
    if user.role is UserRole.STUDENT:
        used = quiz_repo.attempt_counts_for_student(db, [quiz.id], user.id).get(quiz.id, 0)
    return _to_out(quiz, pool, has_attempts, used)


def get_owned_quiz(
    db: Session, teacher: User, quiz_id: int, *, with_questions: bool = False
) -> Quiz:
    quiz = (
        quiz_repo.get_with_questions(db, quiz_id) if with_questions else quiz_repo.get(db, quiz_id)
    )
    if quiz is None:
        raise NotFoundError("Quiz introuvable.", "quiz_not_found")
    if quiz.owner_id != teacher.id:
        raise ForbiddenError("Vous n'êtes pas le propriétaire de ce quiz.", "not_quiz_owner")
    return quiz


def get_visible_quiz(db: Session, user: User, quiz_id: int) -> Quiz:
    """Owners see their drafts; everybody else only sees published quizzes."""
    quiz = quiz_repo.get(db, quiz_id)
    if quiz is None or (quiz.owner_id != user.id and not quiz.is_published):
        raise NotFoundError("Quiz introuvable.", "quiz_not_found")
    return quiz


def publication_problems(quiz: Quiz, pool: dict[Difficulty, int]) -> list[dict]:
    """Each problem: {"type": "no_questions"} or
    {"type": "shortage", "difficulty", "requested", "available"}."""
    if sum(pool.values()) == 0:
        return [{"type": "no_questions"}]
    problems: list[dict] = []
    counts = quiz.selection_counts()
    if uses_random_draw(counts):
        for difficulty, (requested, available) in find_shortages(pool, counts).items():
            problems.append(
                {
                    "type": "shortage",
                    "difficulty": difficulty.value,
                    "requested": requested,
                    "available": available,
                }
            )
    return problems


def _describe_problem_fr(problem: dict) -> str:
    if problem["type"] == "no_questions":
        return "le quiz ne contient aucune question"
    difficulty = _DIFFICULTY_FR[Difficulty(problem["difficulty"])]
    return (
        f"{problem['requested']} question(s) « {difficulty} » demandée(s) "
        f"mais seulement {problem['available']} disponible(s)"
    )


def _ensure_publishable(db: Session, quiz: Quiz) -> None:
    db.flush()
    pool = quiz_repo.difficulty_counts(db, [quiz.id])[quiz.id]
    problems = publication_problems(quiz, pool)
    if problems:
        raise ConflictError(
            "Le quiz ne peut pas être publié : "
            + " ; ".join(_describe_problem_fr(p) for p in problems)
            + ".",
            "quiz_not_publishable",
            {"problems": problems},
        )


def _ensure_unique_question(db: Session, quiz_id: int, text: str, exclude_id: int | None = None):
    key = dedupe_key(text)
    for question in quiz_repo.get_with_questions(db, quiz_id).questions:
        if question.id != exclude_id and dedupe_key(question.text) == key:
            raise ConflictError("Cette question existe déjà dans le quiz.", "duplicate_question")


# --------------------------------------------------------------------------- quizzes


def list_quizzes(db: Session, user: User) -> list[QuizOut]:
    if user.role is UserRole.TEACHER:
        quizzes = quiz_repo.list_by_owner(db, user.id)
    else:
        quizzes = quiz_repo.list_published(db)
    ids = [quiz.id for quiz in quizzes]
    pools = quiz_repo.difficulty_counts(db, ids)
    attempts = quiz_repo.attempt_counts(db, ids)
    used = (
        quiz_repo.attempt_counts_for_student(db, ids, user.id)
        if user.role is UserRole.STUDENT
        else {}
    )
    return [
        _to_out(
            quiz,
            pools[quiz.id],
            attempts.get(quiz.id, 0) > 0,
            used.get(quiz.id, 0) if user.role is UserRole.STUDENT else None,
        )
        for quiz in quizzes
    ]


def get_quiz(db: Session, user: User, quiz_id: int) -> QuizOut:
    return _serialize(db, get_visible_quiz(db, user, quiz_id), user)


def create_quiz(db: Session, teacher: User, data: QuizCreate) -> QuizOut:
    quiz = Quiz(owner_id=teacher.id, is_published=False, **data.model_dump())
    db.add(quiz)
    db.commit()
    return _serialize(db, quiz_repo.get(db, quiz.id), teacher)


def duplicate_quiz(db: Session, teacher: User, quiz_id: int, data: QuizDuplicate) -> QuizOut:
    """Copy the settings and the questions into a new draft. Attempts and import reports stay
    with the original, so the copy is fully editable even when the original is locked."""
    source = get_owned_quiz(db, teacher, quiz_id, with_questions=True)
    copy = Quiz(
        owner_id=teacher.id,
        title=data.title,
        is_published=False,
        **{field: getattr(source, field) for field in COPIED_SETTINGS},
    )
    db.add(copy)
    db.flush()  # the questions need the new quiz id
    db.add_all(
        build_question(
            copy.id,
            question.text,
            question.difficulty,
            question.explanation,
            [(choice.text, choice.is_correct) for choice in question.choices],
            question.source,
        )
        for question in source.questions
    )
    db.commit()
    return _serialize(db, quiz_repo.get(db, copy.id), teacher)


def update_quiz(db: Session, teacher: User, quiz_id: int, data: QuizUpdate) -> QuizOut:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    changes = data.model_dump(exclude_unset=True)

    changed_locked = [
        field
        for field in LOCKED_WHEN_ATTEMPTED
        if field in changes and changes[field] != getattr(quiz, field)
    ]
    if changed_locked and quiz_repo.has_attempts(db, quiz.id):
        raise ConflictError(
            "Des tentatives existent déjà : la durée, le barème et le tirage ne sont plus modifiables.",
            "quiz_locked",
        )

    publish = changes.pop("is_published", quiz.is_published)
    for field, value in changes.items():
        setattr(quiz, field, value)
    if publish:
        _ensure_publishable(db, quiz)
    quiz.is_published = publish
    db.commit()
    return _serialize(db, quiz, teacher)


def delete_quiz(db: Session, teacher: User, quiz_id: int, ip: str | None = None) -> None:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    audit_service.record(
        db,
        teacher,
        audit_service.QUIZ_DELETED,
        details={
            "quiz_id": quiz.id,
            "title": quiz.title,
            "attempts": len(quiz_repo.list_attempt_ids(db, quiz.id)),
        },
        ip=ip,
    )
    db.delete(quiz)
    db.commit()


# --------------------------------------------------------------------------- questions


def build_question(
    quiz_id: int,
    text: str,
    difficulty: Difficulty,
    explanation: str | None,
    choices: list[tuple[str, bool]],
    source: QuestionSource,
) -> Question:
    return Question(
        quiz_id=quiz_id,
        text=text,
        difficulty=difficulty,
        explanation=explanation,
        source=source,
        choices=new_choices(choices),
    )


def new_choices(choices: list[tuple[str, bool]], rng: random.Random | None = None) -> list[Choice]:
    """Build Choice rows, keeping the teacher's display order in `position` but INSERTING them
    in random order. Database ids are assigned in insertion order: without this shuffle the
    correct answer (often typed first) would usually get the smallest id, and the ids are
    visible to students during the quiz."""
    rows = [
        Choice(text=text, is_correct=is_correct, position=position)
        for position, (text, is_correct) in enumerate(choices)
    ]
    (rng or _id_rng).shuffle(rows)
    return rows


def list_questions(db: Session, teacher: User, quiz_id: int) -> list[QuestionOut]:
    quiz = get_owned_quiz(db, teacher, quiz_id, with_questions=True)
    return [QuestionOut.model_validate(question) for question in quiz.questions]


def add_question(db: Session, teacher: User, quiz_id: int, data: QuestionIn) -> QuestionOut:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    _ensure_unique_question(db, quiz.id, data.text)
    question = build_question(
        quiz.id,
        data.text,
        data.difficulty,
        data.explanation,
        [(choice.text, choice.is_correct) for choice in data.choices],
        QuestionSource.MANUAL,
    )
    db.add(question)
    db.commit()
    return QuestionOut.model_validate(quiz_repo.get_question(db, quiz.id, question.id))


def _ensure_editable_questions(db: Session, quiz: Quiz) -> None:
    if quiz_repo.has_attempts(db, quiz.id):
        raise ConflictError(
            "Des tentatives existent déjà : les questions ne peuvent plus être modifiées "
            "ni supprimées (vous pouvez encore en ajouter).",
            "questions_locked",
        )


def update_question(
    db: Session, teacher: User, quiz_id: int, question_id: int, data: QuestionIn
) -> QuestionOut:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    question = quiz_repo.get_question(db, quiz.id, question_id)
    if question is None:
        raise NotFoundError("Question introuvable.", "question_not_found")
    _ensure_editable_questions(db, quiz)
    _ensure_unique_question(db, quiz.id, data.text, exclude_id=question.id)

    question.text = data.text
    question.difficulty = data.difficulty
    question.explanation = data.explanation
    question.choices.clear()
    db.flush()
    question.choices.extend(new_choices([(c.text, c.is_correct) for c in data.choices]))
    if quiz.is_published:
        try:
            _ensure_publishable(db, quiz)
        except ConflictError:
            db.rollback()
            raise
    db.commit()
    return QuestionOut.model_validate(quiz_repo.get_question(db, quiz.id, question.id))


def delete_question(db: Session, teacher: User, quiz_id: int, question_id: int) -> None:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    question = quiz_repo.get_question(db, quiz.id, question_id)
    if question is None:
        raise NotFoundError("Question introuvable.", "question_not_found")
    _ensure_editable_questions(db, quiz)
    db.delete(question)
    if quiz.is_published:
        try:
            _ensure_publishable(db, quiz)
        except ConflictError:
            db.rollback()
            raise
    db.commit()
