from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import ChatRole

MAX_CHAT_MESSAGE_LENGTH = 2000


class ChatMessageIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_LENGTH)
    language: Literal["fr", "en"] = "fr"  # interface language, used when the message is ambiguous

    @field_validator("message")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be empty")
        return value


class HelpMessageIn(ChatMessageIn):
    question_id: int = Field(gt=0)  # the question on the student's screen


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: ChatRole
    content: str
    question_position: int | None
    created_at: datetime


class ChatThreadOut(BaseModel):
    attempt_id: int
    enabled: bool  # false when the server has no LLM configured
    remaining_messages: int
    max_messages: int
    messages: list[ChatMessageOut]
