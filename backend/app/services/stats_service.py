"""Leaderboard and teacher statistics."""

from collections import defaultdict
from datetime import datetime

from sqlalchemy.orm import Session

from app.core.clock import ensure_utc, utcnow
from app.domain.attempt_state import FINAL_STATES
from app.domain.statistics import (
    FinishedAttempt,
    build_leaderboard,
    compute_score_stats,
    success_rate,
)
from app.models import AttemptStatus, User
from app.repositories import attempt_repo
from app.schemas.attempt import (
    LeaderboardOut,
    LeaderboardRow,
    QuestionStat,
    QuizStatsOut,
    ScoreStatsOut,
)
from app.services import quiz_service
from app.services.attempt_service import build_summary, finished_at, sweep_overdue


def leaderboard(db: Session, user: User, quiz_id: int, *, now: datetime | None = None):
    now = now or utcnow()
    quiz = quiz_service.get_visible_quiz(db, user, quiz_id)
    sweep_overdue(db, now, quiz_id=quiz.id)

    finished = [
        FinishedAttempt(
            attempt_id=attempt.id,
            student_id=attempt.student_id,
            student_name=attempt.student.full_name,
            score=attempt.score,
            max_score=attempt.max_score,
            started_at=ensure_utc(attempt.started_at),
            finished_at=finished_at(attempt),
        )
        for attempt in attempt_repo.list_for_quiz(db, quiz.id)
        if attempt.status in FINAL_STATES and attempt.score is not None
    ]
    entries = [
        LeaderboardRow(
            rank=entry.rank,
            attempt_id=entry.attempt.attempt_id,
            student_id=entry.attempt.student_id,
            student_name=entry.attempt.student_name,
            score=float(entry.attempt.score),
            max_score=float(entry.attempt.max_score),
            time_taken_seconds=int(entry.attempt.duration_seconds),
            finished_at=entry.attempt.finished_at,
            is_me=entry.attempt.student_id == user.id,
        )
        for entry in build_leaderboard(finished)
    ]
    return LeaderboardOut(quiz_id=quiz.id, quiz_title=quiz.title, entries=entries)


def quiz_stats(db: Session, teacher: User, quiz_id: int, *, now: datetime | None = None):
    now = now or utcnow()
    quiz = quiz_service.get_owned_quiz(db, teacher, quiz_id)
    sweep_overdue(db, now, quiz_id=quiz.id)

    attempts = attempt_repo.list_for_quiz(db, quiz.id, with_items=True)
    finished = [a for a in attempts if a.status in FINAL_STATES and a.score is not None]

    per_question: dict[int, dict] = defaultdict(
        lambda: {"drawn": 0, "correct": 0, "wrong": 0, "unanswered": 0, "question": None}
    )
    for attempt in finished:
        for item in attempt.items:
            stat = per_question[item.question_id]
            stat["question"] = item.question
            stat["drawn"] += 1
            if item.is_correct is None:
                stat["unanswered"] += 1
            elif item.is_correct:
                stat["correct"] += 1
            else:
                stat["wrong"] += 1

    question_stats = [
        QuestionStat(
            question_id=question_id,
            text=stat["question"].text,
            difficulty=stat["question"].difficulty,
            times_drawn=stat["drawn"],
            correct_count=stat["correct"],
            wrong_count=stat["wrong"],
            unanswered_count=stat["unanswered"],
            success_rate=success_rate(stat["correct"], stat["drawn"]),
        )
        for question_id, stat in sorted(per_question.items())
    ]
    # Hardest questions first: lowest success rate on top.
    question_stats.sort(
        key=lambda q: (q.success_rate if q.success_rate is not None else 2, q.question_id)
    )

    score_stats = compute_score_stats([a.score for a in finished], [a.max_score for a in finished])
    max_scores = {float(a.max_score) for a in attempts}
    return QuizStatsOut(
        quiz_id=quiz.id,
        quiz_title=quiz.title,
        max_score=max_scores.pop() if len(max_scores) == 1 else None,
        total_attempts=len(attempts),
        in_progress_count=sum(1 for a in attempts if a.status is AttemptStatus.IN_PROGRESS),
        submitted_count=sum(1 for a in attempts if a.status is AttemptStatus.SUBMITTED),
        expired_count=sum(1 for a in attempts if a.status is AttemptStatus.EXPIRED),
        scores=ScoreStatsOut(
            count=score_stats.count,
            mean=score_stats.mean,
            median=score_stats.median,
            minimum=score_stats.minimum,
            maximum=score_stats.maximum,
            std_dev=score_stats.std_dev,
            pass_rate=score_stats.pass_rate,
        ),
        questions=question_stats,
        attempts=[build_summary(attempt) for attempt in attempts],
    )
