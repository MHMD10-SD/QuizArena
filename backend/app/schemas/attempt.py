from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import AttemptStatus, Difficulty

# ------------------------------------------------------------------ while taking the quiz
# SECURITY: these models deliberately have NO "is_correct" field. The right answers can
# never leak to the client before the attempt is finished.


class PublicChoice(BaseModel):
    id: int
    text: str


class SessionQuestion(BaseModel):
    question_id: int
    position: int
    text: str
    difficulty: Difficulty
    choices: list[PublicChoice]
    selected_choice_id: int | None


class AttemptSession(BaseModel):
    attempt_id: int
    quiz_id: int
    quiz_title: str
    status: AttemptStatus
    started_at: datetime
    deadline_at: datetime
    server_now: datetime
    remaining_seconds: int
    duration_seconds: int
    points_correct: float
    penalty_wrong: float
    help_enabled: bool  # the teacher allows the AI help during this quiz
    questions: list[SessionQuestion]


class AnswerIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_id: int = Field(gt=0)
    choice_id: int | None = Field(default=None, gt=0)


class SubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answers: list[AnswerIn] = Field(default_factory=list, max_length=500)


# ------------------------------------------------------------------ after the attempt


class CorrectionChoice(BaseModel):
    id: int
    text: str
    is_correct: bool
    selected: bool


class CorrectionItem(BaseModel):
    question_id: int
    position: int
    text: str
    difficulty: Difficulty
    explanation: str | None
    choices: list[CorrectionChoice]
    selected_choice_id: int | None
    is_correct: bool | None
    points_awarded: float


class AttemptResult(BaseModel):
    attempt_id: int
    quiz_id: int
    quiz_title: str
    student_id: int
    student_name: str
    teacher_id: int
    teacher_name: str
    status: AttemptStatus
    started_at: datetime
    deadline_at: datetime
    submitted_at: datetime | None
    time_taken_seconds: int | None
    score: float
    max_score: float
    correct_count: int
    wrong_count: int
    unanswered_count: int
    # False while the student can still retry: `items` is then empty (domain/correction.py).
    correction_available: bool = True
    attempts_left: int | None = None  # only filled for the student
    items: list[CorrectionItem]


class AttemptSummary(BaseModel):
    attempt_id: int
    quiz_id: int
    quiz_title: str
    student_id: int
    student_name: str
    status: AttemptStatus
    started_at: datetime
    deadline_at: datetime
    submitted_at: datetime | None
    score: float | None
    max_score: float
    correct_count: int
    wrong_count: int
    unanswered_count: int


# ------------------------------------------------------------------ leaderboard & stats


class LeaderboardRow(BaseModel):
    rank: int
    attempt_id: int
    student_id: int
    student_name: str
    score: float
    max_score: float
    time_taken_seconds: int
    finished_at: datetime
    is_me: bool


class LeaderboardOut(BaseModel):
    quiz_id: int
    quiz_title: str
    entries: list[LeaderboardRow]


class QuestionStat(BaseModel):
    question_id: int
    text: str
    difficulty: Difficulty
    times_drawn: int
    correct_count: int
    wrong_count: int
    unanswered_count: int
    success_rate: float | None


class ScoreStatsOut(BaseModel):
    count: int
    mean: float | None
    median: float | None
    minimum: float | None
    maximum: float | None
    std_dev: float | None
    pass_rate: float | None


class QuizAttemptRow(AttemptSummary):
    """One attempt in the teacher's results table and CSV export."""

    time_taken_seconds: int | None  # None while the attempt is running
    rank: int | None  # leaderboard rank, only on each student's best attempt


class QuizOverview(BaseModel):
    quiz_id: int
    participants: int  # distinct students
    average: float | None  # 0 to 1, over the finished attempts


class RecentResult(BaseModel):
    attempt_id: int
    student_name: str
    quiz_title: str
    ratio: float  # 0 to 1
    finished_at: datetime


class TeacherOverview(BaseModel):
    """Figures of the teacher's dashboard, for all their quizzes at once."""

    student_count: int
    finished_count: int
    average: float | None
    quizzes: list[QuizOverview]  # only the ones with at least one attempt
    recent: list[RecentResult]


class QuizStatsOut(BaseModel):
    quiz_id: int
    quiz_title: str
    max_score: float | None
    total_attempts: int
    in_progress_count: int
    submitted_count: int
    expired_count: int
    scores: ScoreStatsOut
    questions: list[QuestionStat]
    attempts: list[QuizAttemptRow]
