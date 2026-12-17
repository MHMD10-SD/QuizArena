"""Server-side timing rules.

The server alone decides whether a submission is on time:
accepted if  now <= started_at + duration + network_margin.
"""

import math
from datetime import datetime, timedelta


def compute_deadline(started_at: datetime, duration_seconds: int) -> datetime:
    if duration_seconds <= 0:
        raise ValueError("duration_seconds must be positive")
    return started_at + timedelta(seconds=duration_seconds)


def is_within_deadline(deadline_at: datetime, now: datetime, margin_seconds: int) -> bool:
    if margin_seconds < 0:
        raise ValueError("margin_seconds cannot be negative")
    return now <= deadline_at + timedelta(seconds=margin_seconds)


def remaining_seconds(deadline_at: datetime, now: datetime) -> int:
    """Seconds left before the official deadline (the network margin is not shown to students)."""
    return max(0, math.ceil((deadline_at - now).total_seconds()))
