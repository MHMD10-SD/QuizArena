"""Statistics and leaderboard computations."""

import statistics
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal


@dataclass(frozen=True)
class ScoreStats:
    count: int
    mean: float | None
    median: float | None
    minimum: float | None
    maximum: float | None
    std_dev: float | None
    pass_rate: float | None  # share of attempts with score >= 50% of max score


def compute_score_stats(scores: Sequence[Decimal], max_scores: Sequence[Decimal]) -> ScoreStats:
    if len(scores) != len(max_scores):
        raise ValueError("scores and max_scores must have the same length")
    if not scores:
        return ScoreStats(0, None, None, None, None, None, None)

    values = [float(s) for s in scores]
    passed = sum(
        1 for score, max_score in zip(scores, max_scores, strict=True) if score * 2 >= max_score
    )
    return ScoreStats(
        count=len(values),
        mean=round(statistics.fmean(values), 2),
        median=round(statistics.median(values), 2),
        minimum=round(min(values), 2),
        maximum=round(max(values), 2),
        std_dev=round(statistics.pstdev(values), 2),
        pass_rate=round(passed / len(values), 4),
    )


@dataclass(frozen=True)
class FinishedAttempt:
    attempt_id: int
    student_id: int
    student_name: str
    score: Decimal
    max_score: Decimal
    started_at: datetime
    finished_at: datetime

    @property
    def duration_seconds(self) -> float:
        return (self.finished_at - self.started_at).total_seconds()


@dataclass(frozen=True)
class LeaderboardEntry:
    rank: int
    attempt: FinishedAttempt


def build_leaderboard(attempts: Sequence[FinishedAttempt]) -> list[LeaderboardEntry]:
    """Keep each student's best attempt, then rank by score (desc) and time taken (asc).

    Students with the same score and the same duration share the same rank ("1, 1, 3").
    """

    def sort_key(a: FinishedAttempt):
        return (-a.score, a.duration_seconds, a.finished_at, a.attempt_id)

    best: dict[int, FinishedAttempt] = {}
    for attempt in attempts:
        current = best.get(attempt.student_id)
        if current is None or sort_key(attempt) < sort_key(current):
            best[attempt.student_id] = attempt

    ordered = sorted(best.values(), key=sort_key)
    entries: list[LeaderboardEntry] = []
    for index, attempt in enumerate(ordered):
        previous = entries[-1] if entries else None
        if (
            previous is not None
            and previous.attempt.score == attempt.score
            and previous.attempt.duration_seconds == attempt.duration_seconds
        ):
            rank = previous.rank
        else:
            rank = index + 1
        entries.append(LeaderboardEntry(rank=rank, attempt=attempt))
    return entries


def success_rate(correct: int, answered_or_total: int) -> float | None:
    if answered_or_total == 0:
        return None
    return round(correct / answered_or_total, 4)
