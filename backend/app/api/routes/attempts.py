from fastapi import APIRouter, Response, status

from app.api.deps import CurrentUser, DbSession, Student
from app.schemas.attempt import (
    AnswerIn,
    AttemptResult,
    AttemptSession,
    AttemptSummary,
    SubmitRequest,
)
from app.services import attempt_service

router = APIRouter(tags=["Tentatives"])


@router.post(
    "/quizzes/{quiz_id}/attempts",
    response_model=AttemptSession,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "An attempt was already running: it is resumed"}},
)
def start_attempt(quiz_id: int, student: Student, db: DbSession, response: Response):
    """Start (201) or resume (200) an attempt. The correct answers are NOT included."""
    session, created = attempt_service.start_attempt(db, student, quiz_id)
    if not created:
        response.status_code = status.HTTP_200_OK
    return session


@router.get("/attempts/me", response_model=list[AttemptSummary])
def my_attempts(student: Student, db: DbSession):
    return attempt_service.list_my_attempts(db, student)


@router.get("/attempts/{attempt_id}/session", response_model=AttemptSession)
def get_session(attempt_id: int, student: Student, db: DbSession):
    """State of a running attempt (questions without answers, server time, time left)."""
    return attempt_service.get_session(db, student, attempt_id)


@router.put("/attempts/{attempt_id}/answers", status_code=status.HTTP_204_NO_CONTENT)
def save_answer(attempt_id: int, answer: AnswerIn, student: Student, db: DbSession):
    """Autosave one answer (choice_id=null clears it). Refused once the time is over."""
    attempt_service.save_answer(db, student, attempt_id, answer)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/attempts/{attempt_id}/submit", response_model=AttemptResult)
def submit_attempt(attempt_id: int, payload: SubmitRequest, student: Student, db: DbSession):
    """Submit the attempt. 409 `attempt_expired` if started_at + duration + margin is exceeded."""
    return attempt_service.submit_attempt(db, student, attempt_id, payload)


@router.get("/attempts/{attempt_id}/result", response_model=AttemptResult)
def get_result(attempt_id: int, user: CurrentUser, db: DbSession):
    """Graded attempt with the correction (the student, or the teacher who owns the quiz)."""
    return attempt_service.get_result(db, user, attempt_id)
