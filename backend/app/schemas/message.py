from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import UserRole

MAX_MESSAGE_LENGTH = 2000


class MessageIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    content: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)
    quiz_id: int | None = Field(default=None, gt=0)  # what the message is about

    @field_validator("content", mode="before")
    @classmethod
    def no_null_character(cls, value):
        return value.replace("\x00", "") if isinstance(value, str) else value  # PostgreSQL


class ReadIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    last_id: int = Field(gt=0)


class MessageOut(BaseModel):
    id: int
    mine: bool
    content: str
    quiz_title: str | None
    created_at: datetime


class ContactOut(BaseModel):
    """Someone the user may write to. No email: students must not collect their teachers'."""

    user_id: int
    name: str
    role: UserRole


class ConversationOut(ContactOut):
    last_message: MessageOut | None  # None: nothing written yet
    unread: int


class ThreadOut(BaseModel):
    contact: ContactOut
    messages: list[MessageOut]


class UnreadOut(BaseModel):
    count: int
