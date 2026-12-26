from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.clock import utcnow
from app.models.base import Base, created_at_column, enum_column
from app.models.enums import Difficulty, QuestionSource
from app.models.user import User

if TYPE_CHECKING:
    from app.models.attempt import Attempt


class Quiz(Base):
    __tablename__ = "quizzes"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")

    # Timing
    duration_seconds: Mapped[int] = mapped_column(Integer)

    # Weighted scoring (e.g. +2 for a correct answer, -0.5 for a wrong one, 0 when unanswered)
    points_correct: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("1"))
    penalty_wrong: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("0"))

    # Random draw: how many questions of each difficulty each attempt gets.
    # All three at 0 means "every question of the quiz, shuffled".
    easy_count: Mapped[int] = mapped_column(Integer, default=0)
    medium_count: Mapped[int] = mapped_column(Integer, default=0)
    hard_count: Mapped[int] = mapped_column(Integer, default=0)

    max_attempts: Mapped[int] = mapped_column(Integer, default=1)
    # May students ask the AI to explain the wording during the quiz? (domain/exam_help.py)
    help_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, index=True)

    created_at: Mapped[datetime] = created_at_column()
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    owner: Mapped[User] = relationship()
    questions: Mapped[list["Question"]] = relationship(
        back_populates="quiz",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Question.id",
    )
    attempts: Mapped[list["Attempt"]] = relationship(
        back_populates="quiz", cascade="all, delete-orphan", passive_deletes=True
    )

    def selection_counts(self) -> dict[Difficulty, int]:
        return {
            Difficulty.EASY: self.easy_count,
            Difficulty.MEDIUM: self.medium_count,
            Difficulty.HARD: self.hard_count,
        }


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    quiz_id: Mapped[int] = mapped_column(ForeignKey("quizzes.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text)
    difficulty: Mapped[Difficulty] = enum_column(Difficulty, nullable=False, index=True)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[QuestionSource] = enum_column(
        QuestionSource, nullable=False, default=QuestionSource.MANUAL
    )
    created_at: Mapped[datetime] = created_at_column()

    quiz: Mapped[Quiz] = relationship(back_populates="questions")
    choices: Mapped[list["Choice"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Choice.position",
    )

    @property
    def correct_choice(self) -> "Choice | None":
        return next((choice for choice in self.choices if choice.is_correct), None)


class Choice(Base):
    __tablename__ = "choices"

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(
        ForeignKey("questions.id", ondelete="CASCADE"), index=True
    )
    text: Mapped[str] = mapped_column(String(500))
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer)

    question: Mapped[Question] = relationship(back_populates="choices")
