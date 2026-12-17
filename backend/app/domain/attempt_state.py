"""State machine of an Attempt.

    IN_PROGRESS --submit (on time)-------------> SUBMITTED
    IN_PROGRESS --late submit / deadline passed-> EXPIRED

SUBMITTED and EXPIRED are final: any other transition is illegal.
"""

from app.models.enums import AttemptStatus

ALLOWED_TRANSITIONS: dict[AttemptStatus, frozenset[AttemptStatus]] = {
    AttemptStatus.IN_PROGRESS: frozenset({AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED}),
    AttemptStatus.SUBMITTED: frozenset(),
    AttemptStatus.EXPIRED: frozenset(),
}

FINAL_STATES = frozenset({AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED})


class InvalidTransitionError(Exception):
    def __init__(self, current: AttemptStatus, target: AttemptStatus):
        super().__init__(f"Illegal attempt transition: {current.value} -> {target.value}")
        self.current = current
        self.target = target


def can_transition(current: AttemptStatus, target: AttemptStatus) -> bool:
    return target in ALLOWED_TRANSITIONS[current]


def transition(current: AttemptStatus, target: AttemptStatus) -> AttemptStatus:
    if not can_transition(current, target):
        raise InvalidTransitionError(current, target)
    return target
