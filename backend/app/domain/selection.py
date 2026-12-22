"""Random draw of a subset of questions per difficulty level."""

import random
from collections.abc import Mapping, Sequence

from app.models.enums import Difficulty

DIFFICULTY_ORDER = (Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD)


class InsufficientQuestionsError(Exception):
    def __init__(self, shortages: dict[Difficulty, tuple[int, int]]):
        self.shortages = shortages  # difficulty -> (requested, available)
        parts = [
            f"{difficulty.value}: {requested} requested, {available} available"
            for difficulty, (requested, available) in shortages.items()
        ]
        super().__init__("Not enough questions (" + "; ".join(parts) + ")")


def find_shortages(
    pool_sizes: Mapping[Difficulty, int], counts: Mapping[Difficulty, int]
) -> dict[Difficulty, tuple[int, int]]:
    """Return the difficulties for which more questions are requested than available."""
    shortages: dict[Difficulty, tuple[int, int]] = {}
    for difficulty in DIFFICULTY_ORDER:
        requested = counts.get(difficulty, 0)
        available = pool_sizes.get(difficulty, 0)
        if requested > available:
            shortages[difficulty] = (requested, available)
    return shortages


def uses_random_draw(counts: Mapping[Difficulty, int]) -> bool:
    return sum(counts.get(d, 0) for d in DIFFICULTY_ORDER) > 0


def questions_per_attempt(
    pool_sizes: Mapping[Difficulty, int], counts: Mapping[Difficulty, int]
) -> int:
    if uses_random_draw(counts):
        return sum(counts.get(d, 0) for d in DIFFICULTY_ORDER)
    return sum(pool_sizes.get(d, 0) for d in DIFFICULTY_ORDER)


def select_questions[T](
    pool: Mapping[Difficulty, Sequence[T]],
    counts: Mapping[Difficulty, int],
    rng: random.Random | None = None,
) -> list[T]:
    """Draw `counts[d]` random questions of each difficulty `d`, then shuffle the result.

    When every count is 0 the whole pool is used (shuffled).
    Raises InsufficientQuestionsError if a level does not have enough questions.
    """
    rng = rng or random.SystemRandom()  # unpredictable draw unless a seeded RNG is injected

    if not uses_random_draw(counts):
        selected = [item for d in DIFFICULTY_ORDER for item in pool.get(d, ())]
    else:
        shortages = find_shortages({d: len(pool.get(d, ())) for d in DIFFICULTY_ORDER}, counts)
        if shortages:
            raise InsufficientQuestionsError(shortages)
        selected = []
        for difficulty in DIFFICULTY_ORDER:
            wanted = counts.get(difficulty, 0)
            if wanted:
                selected.extend(rng.sample(list(pool.get(difficulty, ())), wanted))

    rng.shuffle(selected)
    return selected
