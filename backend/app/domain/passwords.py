"""Password rules for new accounts (pure functions, also used by the schema)."""

import secrets
import unicodedata

# Passwords that pass "8 characters, a letter and a digit" but are among the first ones tried
# by attackers (international lists + French and local favourites). Compared case-insensitively.
COMMON_PASSWORDS = frozenset(
    {
        "password1",
        "password12",
        "password123",
        "passw0rd",
        "p@ssw0rd",
        "password2024",
        "password2025",
        "password2026",
        "azerty123",
        "azerty1234",
        "azertyuiop1",
        "qwerty123",
        "qwerty1234",
        "qwertyuiop1",
        "abc12345",
        "abcd1234",
        "abcdef123",
        "a1234567",
        "aa123456",
        "1234567a",
        "12345678a",
        "123456789a",
        "1q2w3e4r",
        "1qaz2wsx",
        "zaq12wsx",
        "iloveyou1",
        "welcome1",
        "welcome123",
        "letmein1",
        "monkey123",
        "dragon123",
        "football1",
        "sunshine1",
        "princess1",
        "admin123",
        "admin1234",
        "administrator1",
        "motdepasse1",
        "motdepasse123",
        "bonjour123",
        "soleil123",
        "doudou123",
        "chouchou1",
        "algerie123",
        "dz123456",
        "quizarena1",
        "quizarena123",
        "quizarena2026",
        "student123",
        "etudiant123",
        "teacher123",
        "enseignant1",
        "test1234",
        "test12345",
        "changeme1",
    }
)


# Easy to read aloud or copy by hand: no 0/o, 1/l/i.
_TEMPORARY_LETTERS = "abcdefghjkmnpqrstuvwxyz"
_TEMPORARY_DIGITS = "23456789"


def generate_temporary_password() -> str:
    """Random password such as `k7mp-x3wd-9trh` (cryptographic generator, about 59 bits)."""
    alphabet = _TEMPORARY_LETTERS + _TEMPORARY_DIGITS
    while True:
        characters = [secrets.choice(alphabet) for _ in range(12)]
        if any(c in _TEMPORARY_LETTERS for c in characters) and any(
            c in _TEMPORARY_DIGITS for c in characters
        ):
            return "-".join("".join(characters[i : i + 4]) for i in (0, 4, 8))


def _normalize(value: str) -> str:
    return unicodedata.normalize("NFKC", value).casefold()


def is_common_password(password: str) -> bool:
    return _normalize(password) in COMMON_PASSWORDS


def contains_personal_info(password: str, email: str, full_name: str = "") -> bool:
    """True when the password contains the email's name part or a word of the full name
    (only parts of 4+ characters, so short names don't block everything)."""
    secret = _normalize(password)
    local_part = _normalize(email.split("@", 1)[0])
    pieces = {local_part, *(_normalize(word) for word in full_name.split())}
    pieces |= {
        _normalize(part) for part in local_part.replace("_", ".").replace("-", ".").split(".")
    }
    return any(len(piece) >= 4 and piece in secret for piece in pieces)
