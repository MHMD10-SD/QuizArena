from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.domain.rich_text import comparison_key
from app.models.enums import Difficulty, QuestionSource

Points = Annotated[Decimal, Field(max_digits=6, decimal_places=2)]

MIN_DURATION = 30
MAX_DURATION = 4 * 60 * 60


class QuizCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=5000)
    duration_seconds: int = Field(ge=MIN_DURATION, le=MAX_DURATION)
    points_correct: Points = Field(default=Decimal("1"), gt=0, le=100)
    penalty_wrong: Points = Field(default=Decimal("0"), ge=0, le=100)
    easy_count: int = Field(default=0, ge=0, le=200)
    medium_count: int = Field(default=0, ge=0, le=200)
    hard_count: int = Field(default=0, ge=0, le=200)
    max_attempts: int = Field(default=1, ge=1, le=10)
    help_enabled: bool = False


class QuizUpdate(BaseModel):
    """Partial update. Only the fields sent are changed."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    duration_seconds: int | None = Field(default=None, ge=MIN_DURATION, le=MAX_DURATION)
    points_correct: Points | None = Field(default=None, gt=0, le=100)
    penalty_wrong: Points | None = Field(default=None, ge=0, le=100)
    easy_count: int | None = Field(default=None, ge=0, le=200)
    medium_count: int | None = Field(default=None, ge=0, le=200)
    hard_count: int | None = Field(default=None, ge=0, le=200)
    max_attempts: int | None = Field(default=None, ge=1, le=10)
    help_enabled: bool | None = None
    is_published: bool | None = None

    @model_validator(mode="after")
    def no_explicit_nulls(self):
        for name in self.model_fields_set:
            if getattr(self, name) is None:
                raise ValueError(f"'{name}' cannot be null")
        return self


class QuizDuplicate(BaseModel):
    """The client names the copy, so the title is in the teacher's language."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=3, max_length=200)


class DifficultyCounts(BaseModel):
    easy: int
    medium: int
    hard: int


class QuizOut(BaseModel):
    id: int
    title: str
    description: str
    duration_seconds: int
    points_correct: float
    penalty_wrong: float
    easy_count: int
    medium_count: int
    hard_count: int
    max_attempts: int
    help_enabled: bool
    ai_available: bool  # false when the server has no LLM configured
    is_published: bool
    owner_id: int
    owner_name: str
    question_count: int
    questions_by_difficulty: DifficultyCounts
    questions_per_attempt: int
    max_score: float
    has_attempts: bool
    attempts_used: int | None = None  # only filled for students
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------- questions (teacher view)


class ChoiceIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    text: str = Field(min_length=1, max_length=500)
    is_correct: bool = False


class QuestionIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    text: str = Field(min_length=3, max_length=1000)
    difficulty: Difficulty = Difficulty.MEDIUM
    explanation: str | None = Field(default=None, max_length=2000)
    choices: list[ChoiceIn] = Field(min_length=2, max_length=6)

    @model_validator(mode="after")
    def check_choices(self):
        correct = sum(1 for choice in self.choices if choice.is_correct)
        if correct != 1:
            raise ValueError("Exactly one choice must be marked as correct")
        seen: set[str] = set()
        for choice in self.choices:
            key = comparison_key(choice.text)
            if key in seen:
                raise ValueError(f"Duplicate choice: '{choice.text}'")
            seen.add(key)
        if self.explanation is not None and not self.explanation:
            self.explanation = None
        return self


class ChoiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    text: str
    is_correct: bool
    position: int


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    quiz_id: int
    text: str
    difficulty: Difficulty
    explanation: str | None
    source: QuestionSource
    choices: list[ChoiceOut]
    created_at: datetime
