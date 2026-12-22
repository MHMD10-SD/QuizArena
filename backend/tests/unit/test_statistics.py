from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.domain.statistics import FinishedAttempt, build_leaderboard, compute_score_stats

T0 = datetime(2026, 1, 10, 9, 0, tzinfo=UTC)


def attempt(attempt_id, student_id, score, seconds, name=None):
    return FinishedAttempt(
        attempt_id=attempt_id,
        student_id=student_id,
        student_name=name or f"student {student_id}",
        score=Decimal(score),
        max_score=Decimal("10"),
        started_at=T0,
        finished_at=T0 + timedelta(seconds=seconds),
    )


def test_score_stats():
    stats = compute_score_stats(
        [Decimal("4"), Decimal("6"), Decimal("8"), Decimal("10")], [Decimal("10")] * 4
    )
    assert stats.count == 4
    assert stats.mean == 7.0
    assert stats.median == 7.0
    assert (stats.minimum, stats.maximum) == (4.0, 10.0)
    assert stats.std_dev == 2.24
    assert stats.pass_rate == 0.75  # 6, 8 and 10 are >= 50 %


def test_score_stats_empty():
    stats = compute_score_stats([], [])
    assert stats.count == 0 and stats.mean is None


def test_leaderboard_keeps_best_attempt_and_breaks_ties_by_time():
    entries = build_leaderboard(
        [
            attempt(1, student_id=1, score="6", seconds=100),
            attempt(2, student_id=1, score="9", seconds=200),  # best attempt of student 1
            attempt(3, student_id=2, score="9", seconds=150),  # same score, faster -> first
            attempt(4, student_id=3, score="3", seconds=50),
        ]
    )
    assert [(e.rank, e.attempt.attempt_id) for e in entries] == [(1, 3), (2, 2), (3, 4)]


def test_leaderboard_exact_ties_share_rank():
    entries = build_leaderboard(
        [
            attempt(1, 1, "8", 60),
            attempt(2, 2, "8", 60),
            attempt(3, 3, "5", 60),
        ]
    )
    assert [e.rank for e in entries] == [1, 1, 3]
