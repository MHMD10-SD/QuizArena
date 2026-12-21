"""When may a student see the correct answers? (pure rule)

Showing them while the student can still retry would let anyone submit a blank attempt, copy
the answer key and get a perfect score on the next one.
"""


def attempts_left(*, used: int, allowed: int) -> int:
    return max(0, allowed - used)


def is_unlocked(*, used: int, allowed: int, quiz_open: bool, attempt_running: bool) -> bool:
    """`used` counts every attempt of the student on the quiz, the running one included.

    - never while an attempt is running (the last one would otherwise unlock the first review);
    - then once no attempt is left, or once the teacher has closed (unpublished) the quiz.
    """
    if attempt_running:
        return False
    return not quiz_open or attempts_left(used=used, allowed=allowed) == 0
