"""Sliding-window rate limiting (pure functions).

Used against password guessing: after `max_events` failures inside `window_seconds`, further
attempts are refused until the oldest counted failure leaves the window.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta


@dataclass(frozen=True)
class Limit:
    max_events: int
    window_seconds: int

    def __post_init__(self) -> None:
        if self.max_events < 1 or self.window_seconds < 1:
            raise ValueError("max_events and window_seconds must be positive")


def retry_after(event_times: Sequence[datetime], now: datetime, limit: Limit) -> int | None:
    """Seconds to wait before the next attempt is allowed, or None when it is allowed now."""
    window = timedelta(seconds=limit.window_seconds)
    recent = sorted(t for t in event_times if now - window < t <= now)
    if len(recent) < limit.max_events:
        return None
    # Allowed again once enough events have aged out to drop below the limit.
    pivot = recent[len(recent) - limit.max_events]
    return max(1, math.ceil((pivot + window - now).total_seconds()))
