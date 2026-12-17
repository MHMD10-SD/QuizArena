from datetime import UTC, datetime, timedelta

import pytest

from app.domain.attempt_state import InvalidTransitionError, can_transition, transition
from app.domain.timing import compute_deadline, is_within_deadline, remaining_seconds
from app.models.enums import AttemptStatus

START = datetime(2026, 1, 10, 9, 0, 0, tzinfo=UTC)


class TestTiming:
    def test_deadline_is_start_plus_duration(self):
        assert compute_deadline(START, 300) == START + timedelta(minutes=5)

    def test_duration_must_be_positive(self):
        with pytest.raises(ValueError):
            compute_deadline(START, 0)

    @pytest.mark.parametrize(
        ("seconds_after_deadline", "accepted"),
        [(-60, True), (0, True), (10, True), (11, False), (3600, False)],
    )
    def test_submission_accepted_only_within_deadline_plus_margin(
        self, seconds_after_deadline, accepted
    ):
        deadline = compute_deadline(START, 300)
        now = deadline + timedelta(seconds=seconds_after_deadline)
        assert is_within_deadline(deadline, now, margin_seconds=10) is accepted

    def test_remaining_seconds_never_negative_and_rounds_up(self):
        deadline = compute_deadline(START, 60)
        assert remaining_seconds(deadline, START) == 60
        assert remaining_seconds(deadline, START + timedelta(seconds=59.2)) == 1
        assert remaining_seconds(deadline, START + timedelta(minutes=5)) == 0


class TestAttemptStateMachine:
    @pytest.mark.parametrize("target", [AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED])
    def test_in_progress_can_be_closed(self, target):
        assert transition(AttemptStatus.IN_PROGRESS, target) is target

    @pytest.mark.parametrize(
        ("current", "target"),
        [
            (AttemptStatus.SUBMITTED, AttemptStatus.IN_PROGRESS),
            (AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED),
            (AttemptStatus.EXPIRED, AttemptStatus.SUBMITTED),
            (AttemptStatus.EXPIRED, AttemptStatus.IN_PROGRESS),
            (AttemptStatus.IN_PROGRESS, AttemptStatus.IN_PROGRESS),
        ],
    )
    def test_illegal_transitions_are_refused(self, current, target):
        assert not can_transition(current, target)
        with pytest.raises(InvalidTransitionError):
            transition(current, target)
