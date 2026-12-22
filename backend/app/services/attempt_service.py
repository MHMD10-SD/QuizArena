"""Taking a quiz: start, autosave, submit — with server-side timing and grading.

Anti-cheat rules:
* the correct answers are never sent while the attempt is in progress, nor afterwards as long
  as the student can still retry the quiz (domain/correction.py);
* the server records started_at / deadline_at and is the only judge of time:
  a submission after deadline + network margin is REJECTED (the attempt becomes EXPIRED and
  only the answers autosaved in time are graded);
* questions and choice order are drawn on the server with a cryptographic RNG.
"""

import random
from datetime import datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import ensure_utc, utcnow
from app.core.config import get_settings
from app.core.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnprocessableError,
)
from app.domain import correction
from app.domain.attempt_state import transition
from app.domain.scoring import (
    Outcome,
    ScoringRule,
    max_score_for,
    outcome_of,
    points_for,
    score_attempt,
)
from app.domain.selection import InsufficientQuestionsError, select_questions
from app.domain.timing import compute_deadline, is_within_deadline, remaining_seconds
from app.models import Attempt, AttemptQuestion, AttemptStatus, User, UserRole
from app.repositories import attempt_repo, quiz_repo
from app.schemas.attempt import (
    AnswerIn,
    AttemptResult,
    AttemptSession,
    AttemptSummary,
    CorrectionChoice,
    CorrectionItem,
    PublicChoice,
    SessionQuestion,
    SubmitRequest,
)

_secure_rng = random.SystemRandom()


def _margin() -> int:
    return get_settings().network_margin_seconds


def scoring_rule(attempt: Attempt) -> ScoringRule:
    return ScoringRule(attempt.quiz.points_correct, attempt.quiz.penalty_wrong)


def is_on_time(attempt: Attempt, now: datetime) -> bool:
    return is_within_deadline(ensure_utc(attempt.deadline_at), now, _margin())


# --------------------------------------------------------------------------- grading


def grade(attempt: Attempt) -> None:
    """Grade every drawn question from the stored answers and fill the attempt's score."""
    rule = scoring_rule(attempt)
    outcomes = []
    for item in attempt.items:
        correct = item.question.correct_choice
        outcome = outcome_of(item.selected_choice_id, correct.id if correct else None)
        item.is_correct = None if outcome is Outcome.UNANSWERED else outcome is Outcome.CORRECT
        item.points_awarded = points_for(outcome, rule)
        outcomes.append(outcome)
    summary = score_attempt(outcomes, rule)
    attempt.score = summary.score
    attempt.correct_count = summary.correct
    attempt.wrong_count = summary.wrong
    attempt.unanswered_count = summary.unanswered


def expire(attempt: Attempt) -> None:
    attempt.status = transition(attempt.status, AttemptStatus.EXPIRED)
    grade(attempt)


def expire_if_overdue(attempt: Attempt, now: datetime) -> bool:
    if attempt.status is AttemptStatus.IN_PROGRESS and not is_on_time(attempt, now):
        expire(attempt)
        return True
    return False


def sweep_overdue(
    db: Session,
    now: datetime,
    *,
    quiz_id: int | None = None,
    student_id: int | None = None,
    owner_id: int | None = None,
) -> None:
    """Lazily close attempts whose time is over (no cron job needed)."""
    cutoff = now - timedelta(seconds=_margin())
    ids = attempt_repo.list_overdue_ids(
        db, cutoff, quiz_id=quiz_id, student_id=student_id, owner_id=owner_id
    )
    if not ids:
        return
    for attempt_id in ids:
        attempt = attempt_repo.get_full(db, attempt_id, for_update=True)
        if attempt is not None:
            expire_if_overdue(attempt, now)
    db.commit()


# --------------------------------------------------------------------------- serialisation


def build_session(attempt: Attempt, now: datetime) -> AttemptSession:
    questions = []
    for item in attempt.items:
        by_id = {choice.id: choice for choice in item.question.choices}
        questions.append(
            SessionQuestion(
                question_id=item.question_id,
                position=item.position,
                text=item.question.text,
                difficulty=item.question.difficulty,
                choices=[
                    PublicChoice(id=by_id[cid].id, text=by_id[cid].text)
                    for cid in item.choice_order
                    if cid in by_id
                ],
                selected_choice_id=item.selected_choice_id,
            )
        )
    deadline = ensure_utc(attempt.deadline_at)
    return AttemptSession(
        attempt_id=attempt.id,
        quiz_id=attempt.quiz_id,
        quiz_title=attempt.quiz.title,
        status=attempt.status,
        started_at=ensure_utc(attempt.started_at),
        deadline_at=deadline,
        server_now=now,
        remaining_seconds=remaining_seconds(deadline, now),
        duration_seconds=attempt.quiz.duration_seconds,
        points_correct=float(attempt.quiz.points_correct),
        penalty_wrong=float(attempt.quiz.penalty_wrong),
        help_enabled=attempt.quiz.help_enabled,
        questions=questions,
    )


def finished_at(attempt: Attempt) -> datetime:
    """Submitted attempts end at submission; expired ones at their deadline."""
    return ensure_utc(attempt.submitted_at or attempt.deadline_at)


def correction_status(db: Session, attempt: Attempt, now: datetime) -> tuple[bool, int]:
    """(may the student see the correct answers of this attempt?, attempts left)"""
    quiz = attempt.quiz
    # A later attempt whose time is over no longer counts as running.
    sweep_overdue(db, now, quiz_id=quiz.id, student_id=attempt.student_id)
    used = attempt_repo.count_for_student(db, quiz.id, attempt.student_id)
    running = attempt_repo.find_in_progress(db, quiz.id, attempt.student_id) is not None
    unlocked = correction.is_unlocked(
        used=used,
        allowed=quiz.max_attempts,
        quiz_open=quiz.is_published,
        attempt_running=running,
    )
    return unlocked, correction.attempts_left(used=used, allowed=quiz.max_attempts)


def build_student_result(db: Session, attempt: Attempt, now: datetime) -> AttemptResult:
    """What the student who took the attempt may see: the score, and the correct answers only
    once they can no longer be used for another try."""
    unlocked, left = correction_status(db, attempt, now)
    result = build_result(attempt, with_correction=unlocked)
    result.attempts_left = left
    return result


def build_result(attempt: Attempt, *, with_correction: bool = True) -> AttemptResult:
    items = []
    for item in attempt.items if with_correction else ():
        by_id = {choice.id: choice for choice in item.question.choices}
        ordered = [by_id[cid] for cid in item.choice_order if cid in by_id]
        items.append(
            CorrectionItem(
                question_id=item.question_id,
                position=item.position,
                text=item.question.text,
                difficulty=item.question.difficulty,
                explanation=item.question.explanation,
                choices=[
                    CorrectionChoice(
                        id=choice.id,
                        text=choice.text,
                        is_correct=choice.is_correct,
                        selected=choice.id == item.selected_choice_id,
                    )
                    for choice in ordered
                ],
                selected_choice_id=item.selected_choice_id,
                is_correct=item.is_correct,
                points_awarded=float(item.points_awarded or 0),
            )
        )
    started = ensure_utc(attempt.started_at)
    return AttemptResult(
        attempt_id=attempt.id,
        quiz_id=attempt.quiz_id,
        quiz_title=attempt.quiz.title,
        student_id=attempt.student_id,
        student_name=attempt.student.full_name,
        teacher_id=attempt.quiz.owner_id,
        teacher_name=attempt.quiz.owner.full_name,
        status=attempt.status,
        started_at=started,
        deadline_at=ensure_utc(attempt.deadline_at),
        submitted_at=ensure_utc(attempt.submitted_at) if attempt.submitted_at else None,
        time_taken_seconds=int((finished_at(attempt) - started).total_seconds()),
        score=float(attempt.score or 0),
        max_score=float(attempt.max_score),
        correct_count=attempt.correct_count,
        wrong_count=attempt.wrong_count,
        unanswered_count=attempt.unanswered_count,
        correction_available=with_correction,
        items=items,
    )


def build_summary(attempt: Attempt) -> AttemptSummary:
    return AttemptSummary(
        attempt_id=attempt.id,
        quiz_id=attempt.quiz_id,
        quiz_title=attempt.quiz.title,
        student_id=attempt.student_id,
        student_name=attempt.student.full_name,
        status=attempt.status,
        started_at=ensure_utc(attempt.started_at),
        deadline_at=ensure_utc(attempt.deadline_at),
        submitted_at=ensure_utc(attempt.submitted_at) if attempt.submitted_at else None,
        score=float(attempt.score) if attempt.score is not None else None,
        max_score=float(attempt.max_score),
        correct_count=attempt.correct_count,
        wrong_count=attempt.wrong_count,
        unanswered_count=attempt.unanswered_count,
    )


# --------------------------------------------------------------------------- access


def _load_for_student(
    db: Session, student: User, attempt_id: int, *, for_update: bool = False
) -> Attempt:
    attempt = attempt_repo.get_full(db, attempt_id, for_update=for_update)
    if attempt is None:
        raise NotFoundError("Tentative introuvable.", "attempt_not_found")
    if attempt.student_id != student.id:
        raise ForbiddenError("Cette tentative ne vous appartient pas.", "not_attempt_owner")
    return attempt


def _ensure_in_progress(attempt: Attempt) -> None:
    if attempt.status is not AttemptStatus.IN_PROGRESS:
        raise ConflictError("Cette tentative est déjà terminée.", "attempt_finished")


def _reject_if_late(db: Session, attempt: Attempt, now: datetime) -> None:
    if not is_on_time(attempt, now):
        expire(attempt)
        db.commit()
        raise ConflictError(
            "Temps écoulé : la soumission est refusée. Seules les réponses enregistrées "
            "avant la fin du chrono ont été corrigées.",
            "attempt_expired",
        )


# --------------------------------------------------------------------------- use cases


def start_attempt(
    db: Session,
    student: User,
    quiz_id: int,
    *,
    now: datetime | None = None,
    rng: random.Random | None = None,
) -> tuple[AttemptSession, bool]:
    """Start a new attempt, or resume the running one. Returns (session, created)."""
    now = now or utcnow()
    rng = rng or _secure_rng

    quiz = quiz_repo.get(db, quiz_id)
    if quiz is None or not quiz.is_published:
        raise NotFoundError("Quiz introuvable.", "quiz_not_found")

    sweep_overdue(db, now, quiz_id=quiz.id, student_id=student.id)

    running = attempt_repo.find_in_progress(db, quiz.id, student.id)
    if running is not None:
        return build_session(attempt_repo.get_full(db, running.id), now), False

    if attempt_repo.count_for_student(db, quiz.id, student.id) >= quiz.max_attempts:
        raise ConflictError(
            "Vous avez atteint le nombre maximal de tentatives pour ce quiz.",
            "max_attempts_reached",
        )

    pool = quiz_repo.list_questions_by_difficulty(db, quiz.id)
    try:
        selected = select_questions(pool, quiz.selection_counts(), rng)
    except InsufficientQuestionsError as exc:
        raise ConflictError(
            "Ce quiz n'a pas assez de questions pour le tirage demandé.", "quiz_not_ready"
        ) from exc
    if not selected:
        raise ConflictError("Ce quiz ne contient aucune question.", "quiz_not_ready")

    rule = ScoringRule(quiz.points_correct, quiz.penalty_wrong)
    attempt = Attempt(
        quiz_id=quiz.id,
        student_id=student.id,
        status=AttemptStatus.IN_PROGRESS,
        started_at=now,
        deadline_at=compute_deadline(now, quiz.duration_seconds),
        max_score=max_score_for(len(selected), rule),
    )
    for position, question in enumerate(selected, start=1):
        order = [choice.id for choice in question.choices]
        rng.shuffle(order)
        attempt.items.append(
            AttemptQuestion(question_id=question.id, position=position, choice_order=order)
        )
    db.add(attempt)
    try:
        db.commit()
    except IntegrityError:
        # A concurrent request created the in-progress attempt first: resume it.
        db.rollback()
        running = attempt_repo.find_in_progress(db, quiz.id, student.id)
        if running is None:
            raise
        return build_session(attempt_repo.get_full(db, running.id), now), False

    return build_session(attempt_repo.get_full(db, attempt.id), now), True


def get_session(db: Session, student: User, attempt_id: int, *, now: datetime | None = None):
    now = now or utcnow()
    attempt = _load_for_student(db, student, attempt_id, for_update=True)
    if expire_if_overdue(attempt, now):
        db.commit()
    _ensure_in_progress(attempt)
    return build_session(attempt, now)


def _validated_choice(item: AttemptQuestion, choice_id: int | None) -> int | None:
    if choice_id is not None and choice_id not in item.choice_order:
        raise UnprocessableError("Ce choix n'appartient pas à la question.", "invalid_choice")
    return choice_id


def save_answer(
    db: Session, student: User, attempt_id: int, answer: AnswerIn, *, now: datetime | None = None
) -> None:
    now = now or utcnow()
    attempt = _load_for_student(db, student, attempt_id, for_update=True)
    _ensure_in_progress(attempt)
    _reject_if_late(db, attempt, now)

    item = next((i for i in attempt.items if i.question_id == answer.question_id), None)
    if item is None:
        raise UnprocessableError(
            "Cette question ne fait pas partie de la tentative.", "invalid_question"
        )
    item.selected_choice_id = _validated_choice(item, answer.choice_id)
    item.answered_at = now
    db.commit()


def submit_attempt(
    db: Session,
    student: User,
    attempt_id: int,
    payload: SubmitRequest,
    *,
    now: datetime | None = None,
) -> AttemptResult:
    now = now or utcnow()
    attempt = _load_for_student(db, student, attempt_id, for_update=True)
    _ensure_in_progress(attempt)
    _reject_if_late(db, attempt, now)

    items = {item.question_id: item for item in attempt.items}
    seen: set[int] = set()
    validated: list[tuple[AttemptQuestion, int | None]] = []
    for answer in payload.answers:
        if answer.question_id in seen:
            raise UnprocessableError(
                f"Réponse en double pour la question {answer.question_id}.",
                "duplicate_answer",
                {"question_id": answer.question_id},
            )
        seen.add(answer.question_id)
        item = items.get(answer.question_id)
        if item is None:
            raise UnprocessableError(
                f"La question {answer.question_id} ne fait pas partie de la tentative.",
                "invalid_question",
                {"question_id": answer.question_id},
            )
        validated.append((item, _validated_choice(item, answer.choice_id)))

    for item, choice_id in validated:
        item.selected_choice_id = choice_id
        item.answered_at = now

    grade(attempt)
    attempt.status = transition(attempt.status, AttemptStatus.SUBMITTED)
    attempt.submitted_at = now
    db.commit()
    return build_student_result(db, attempt, now)


def get_result(db: Session, user: User, attempt_id: int, *, now: datetime | None = None):
    now = now or utcnow()
    attempt = attempt_repo.get_full(db, attempt_id, for_update=True)
    if attempt is None:
        raise NotFoundError("Tentative introuvable.", "attempt_not_found")
    is_student_owner = user.role is UserRole.STUDENT and attempt.student_id == user.id
    is_quiz_owner = user.role is UserRole.TEACHER and attempt.quiz.owner_id == user.id
    if not (is_student_owner or is_quiz_owner):
        raise ForbiddenError("Vous n'avez pas accès à cette tentative.", "not_attempt_owner")

    if expire_if_overdue(attempt, now):
        db.commit()
    if attempt.status is AttemptStatus.IN_PROGRESS:
        raise ConflictError(
            "La tentative est encore en cours : la correction sera visible après la soumission.",
            "attempt_in_progress",
        )
    if is_student_owner:
        return build_student_result(db, attempt, now)
    return build_result(attempt)


def list_my_attempts(db: Session, student: User, *, now: datetime | None = None):
    now = now or utcnow()
    sweep_overdue(db, now, student_id=student.id)
    return [build_summary(attempt) for attempt in attempt_repo.list_for_student(db, student.id)]
