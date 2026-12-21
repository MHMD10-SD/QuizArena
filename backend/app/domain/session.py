"""How long can a login be kept alive without typing the password again? (pure rule)"""

from datetime import datetime, timedelta


def can_renew(
    *, started_at: datetime, now: datetime, max_hours: int, attempt_running: bool
) -> bool:
    """Tokens are short-lived (1 h) and renewed while the app is in use.

    - The total length is capped, so a stolen token cannot be renewed for ever.
    - The cap never interrupts a quiz: an attempt has its own deadline, which ends the exception.
    """
    return attempt_running or now - started_at < timedelta(hours=max_hours)
