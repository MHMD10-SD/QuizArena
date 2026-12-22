"""Choice ids are visible to students during a quiz: they must not reveal the right answer."""

import random

from app.services.quiz_service import new_choices

CHOICES = [("right", True), ("wrong 1", False), ("wrong 2", False), ("wrong 3", False)]


def test_display_order_is_kept_in_position():
    rows = new_choices(CHOICES, random.Random(7))
    by_position = sorted(rows, key=lambda row: row.position)
    assert [(row.text, row.is_correct) for row in by_position] == CHOICES


def test_rows_are_inserted_in_random_order():
    # Insertion order == id order. Over many questions, the correct choice must not
    # always be inserted first (it is the first one typed by the teacher here).
    rng = random.Random(2026)
    first_inserted_is_correct = [new_choices(CHOICES, rng)[0].is_correct for _ in range(200)]
    share = sum(first_inserted_is_correct) / len(first_inserted_is_correct)
    assert 0.1 < share < 0.4  # ~1/4 expected with 4 choices
