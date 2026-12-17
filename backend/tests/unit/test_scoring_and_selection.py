import random
from decimal import Decimal

import pytest

from app.domain.scoring import Outcome, ScoringRule, outcome_of, score_attempt
from app.domain.selection import InsufficientQuestionsError, select_questions
from app.models.enums import Difficulty

RULE = ScoringRule(points_correct=Decimal("2"), penalty_wrong=Decimal("0.5"))


class TestScoring:
    def test_outcome_detection(self):
        assert outcome_of(None, 7) is Outcome.UNANSWERED
        assert outcome_of(7, 7) is Outcome.CORRECT
        assert outcome_of(3, 7) is Outcome.WRONG

    def test_weighted_score_plus_two_minus_half(self):
        outcomes = [Outcome.CORRECT] * 3 + [Outcome.WRONG] * 2 + [Outcome.UNANSWERED]
        summary = score_attempt(outcomes, RULE)
        assert summary.score == Decimal("5.0")  # 3*2 - 2*0.5
        assert summary.max_score == Decimal("12")
        assert (summary.correct, summary.wrong, summary.unanswered) == (3, 2, 1)

    def test_score_can_go_below_zero(self):
        summary = score_attempt([Outcome.WRONG, Outcome.WRONG], RULE)
        assert summary.score == Decimal("-1.0")

    def test_decimal_arithmetic_has_no_float_drift(self):
        rule = ScoringRule(points_correct=Decimal("0.1"), penalty_wrong=Decimal("0"))
        summary = score_attempt([Outcome.CORRECT] * 3, rule)
        assert summary.score == Decimal("0.3")  # 0.1 + 0.1 + 0.1 != 0.3 with floats

    @pytest.mark.parametrize(("correct", "penalty"), [("0", "0"), ("-1", "0"), ("1", "-0.5")])
    def test_invalid_rules_are_rejected(self, correct, penalty):
        with pytest.raises(ValueError):
            ScoringRule(Decimal(correct), Decimal(penalty))


def make_pool(easy: int, medium: int, hard: int) -> dict[Difficulty, list[str]]:
    return {
        Difficulty.EASY: [f"e{i}" for i in range(easy)],
        Difficulty.MEDIUM: [f"m{i}" for i in range(medium)],
        Difficulty.HARD: [f"h{i}" for i in range(hard)],
    }


class TestRandomSelection:
    def test_draws_exact_count_per_difficulty(self):
        pool = make_pool(5, 5, 5)
        counts = {Difficulty.EASY: 2, Difficulty.MEDIUM: 1, Difficulty.HARD: 3}
        selected = select_questions(pool, counts, random.Random(1))
        assert len(selected) == 6
        assert len(set(selected)) == 6  # no duplicates
        assert sum(q.startswith("e") for q in selected) == 2
        assert sum(q.startswith("m") for q in selected) == 1
        assert sum(q.startswith("h") for q in selected) == 3

    def test_all_counts_zero_means_whole_pool_shuffled(self):
        pool = make_pool(2, 2, 1)
        selected = select_questions(pool, {}, random.Random(1))
        assert sorted(selected) == sorted(q for qs in pool.values() for q in qs)

    def test_same_seed_same_draw(self):
        pool = make_pool(10, 10, 10)
        counts = {Difficulty.EASY: 3, Difficulty.HARD: 2}
        assert select_questions(pool, counts, random.Random(42)) == select_questions(
            pool, counts, random.Random(42)
        )

    def test_not_enough_questions_raises_with_details(self):
        pool = make_pool(1, 5, 0)
        counts = {Difficulty.EASY: 2, Difficulty.HARD: 1}
        with pytest.raises(InsufficientQuestionsError) as error:
            select_questions(pool, counts, random.Random(1))
        assert error.value.shortages == {Difficulty.EASY: (2, 1), Difficulty.HARD: (1, 0)}
