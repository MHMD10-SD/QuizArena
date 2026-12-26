from enum import StrEnum


class UserRole(StrEnum):
    TEACHER = "teacher"
    STUDENT = "student"
    ADMIN = "admin"  # manages accounts: promotes students to teachers


class Difficulty(StrEnum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class AttemptStatus(StrEnum):
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    EXPIRED = "expired"


class QuestionSource(StrEnum):
    MANUAL = "manual"
    CSV = "csv"
    JSON = "json"
    OPENTDB = "opentdb"


class ChatRole(StrEnum):
    USER = "user"
    ASSISTANT = "assistant"


class ChatKind(StrEnum):
    REVIEW = "review"  # after the quiz, about the results
    HELP = "help"  # during the quiz, about the wording


class ImportSource(StrEnum):
    CSV = "csv"
    JSON = "json"
    OPENTDB = "opentdb"
