"""Weighted scoring, computed with Decimal to avoid float rounding errors.

correct answer     -> +points_correct
wrong answer       -> -penalty_wrong
no answer          -> 0
"""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum


class Outcome(StrEnum):
    CORRECT = "correct"
    WRONG = "wrong"
    UNANSWERED = "unanswered"


@dataclass(frozen=True)
class ScoringRule:
    points_correct: Decimal
    penalty_wrong: Decimal

    def __post_init__(self) -> None:
        if self.points_correct <= 0:
            raise ValueError("points_correct must be strictly positive")
        if self.penalty_wrong < 0:
            raise ValueError("penalty_wrong cannot be negative (it is subtracted)")


@dataclass(frozen=True)
class ScoreSummary:
    score: Decimal
    max_score: Decimal
    correct: int
    wrong: int
    unanswered: int


def outcome_of(selected_choice_id: int | None, correct_choice_id: int | None) -> Outcome:
    if selected_choice_id is None:
        return Outcome.UNANSWERED
    return Outcome.CORRECT if selected_choice_id == correct_choice_id else Outcome.WRONG


def points_for(outcome: Outcome, rule: ScoringRule) -> Decimal:
    if outcome is Outcome.CORRECT:
        return rule.points_correct
    if outcome is Outcome.WRONG:
        return -rule.penalty_wrong
    return Decimal("0")


def max_score_for(question_count: int, rule: ScoringRule) -> Decimal:
    return rule.points_correct * question_count


def score_attempt(outcomes: Iterable[Outcome], rule: ScoringRule) -> ScoreSummary:
    outcomes = list(outcomes)
    score = sum((points_for(outcome, rule) for outcome in outcomes), Decimal("0"))
    return ScoreSummary(
        score=score,
        max_score=max_score_for(len(outcomes), rule),
        correct=sum(1 for o in outcomes if o is Outcome.CORRECT),
        wrong=sum(1 for o in outcomes if o is Outcome.WRONG),
        unanswered=sum(1 for o in outcomes if o is Outcome.UNANSWERED),
    )
