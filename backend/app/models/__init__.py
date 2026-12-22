"""ORM models. Importing this package registers every table on Base.metadata."""

from app.models.attempt import Attempt, AttemptQuestion
from app.models.base import Base
from app.models.chat import ChatMessage
from app.models.enums import (
    AttemptStatus,
    ChatKind,
    ChatRole,
    Difficulty,
    ImportSource,
    QuestionSource,
    UserRole,
)
from app.models.import_report import ImportReport
from app.models.message import Conversation, DirectMessage
from app.models.quiz import Choice, Question, Quiz
from app.models.security import AuditEvent, AuthAttempt
from app.models.user import User

__all__ = [
    "Attempt",
    "AttemptQuestion",
    "AttemptStatus",
    "AuditEvent",
    "AuthAttempt",
    "Base",
    "ChatKind",
    "ChatMessage",
    "ChatRole",
    "Choice",
    "Conversation",
    "Difficulty",
    "DirectMessage",
    "ImportReport",
    "ImportSource",
    "Question",
    "QuestionSource",
    "Quiz",
    "User",
    "UserRole",
]
