"""When the correct answers become visible to a student."""

import pytest

from app.domain.correction import attempts_left, is_unlocked


@pytest.mark.parametrize(
    "used, allowed, quiz_open, running, expected",
    [
        (1, 1, True, False, True),  # single attempt: visible right away
        (1, 2, True, False, False),  # a retry is possible
        (2, 2, True, True, False),  # last attempt still running
        (2, 2, True, False, True),
        (1, 3, False, False, True),  # quiz closed by the teacher: no retry possible
        (1, 3, False, True, False),  # closed, but an attempt is still running
        (3, 2, True, False, True),  # the teacher lowered the limit afterwards
    ],
)
def test_unlock_rule(used, allowed, quiz_open, running, expected):
    assert (
        is_unlocked(used=used, allowed=allowed, quiz_open=quiz_open, attempt_running=running)
        is expected
    )


def test_attempts_left_is_never_negative():
    assert attempts_left(used=1, allowed=3) == 2
    assert attempts_left(used=4, allowed=3) == 0
