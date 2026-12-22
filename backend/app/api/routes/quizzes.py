from fastapi import APIRouter, Response, status

from app.api.deps import ClientIp, CurrentUser, DbSession, Teacher
from app.schemas.attempt import LeaderboardOut, QuizStatsOut, TeacherOverview
from app.schemas.quiz import (
    QuestionIn,
    QuestionOut,
    QuizCreate,
    QuizDuplicate,
    QuizOut,
    QuizUpdate,
)
from app.services import quiz_service, stats_service

router = APIRouter(prefix="/quizzes", tags=["Quiz"])


@router.get("", response_model=list[QuizOut])
def list_quizzes(user: CurrentUser, db: DbSession):
    """Teachers: their own quizzes (drafts included). Students: published quizzes."""
    return quiz_service.list_quizzes(db, user)


@router.post("", response_model=QuizOut, status_code=status.HTTP_201_CREATED)
def create_quiz(data: QuizCreate, teacher: Teacher, db: DbSession):
    return quiz_service.create_quiz(db, teacher, data)


@router.get("/overview", response_model=TeacherOverview)
def overview(teacher: Teacher, db: DbSession):
    """Students, averages and latest results over all the teacher's quizzes."""
    return stats_service.teacher_overview(db, teacher)


@router.get("/{quiz_id}", response_model=QuizOut)
def get_quiz(quiz_id: int, user: CurrentUser, db: DbSession):
    return quiz_service.get_quiz(db, user, quiz_id)


@router.patch("/{quiz_id}", response_model=QuizOut)
def update_quiz(quiz_id: int, data: QuizUpdate, teacher: Teacher, db: DbSession):
    """Partial update; set is_published=true to publish (checked: enough questions...)."""
    return quiz_service.update_quiz(db, teacher, quiz_id, data)


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quiz(quiz_id: int, teacher: Teacher, db: DbSession, ip: ClientIp):
    """Deletes the quiz with its attempts (audited)."""
    quiz_service.delete_quiz(db, teacher, quiz_id, ip)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{quiz_id}/duplicate", response_model=QuizOut, status_code=status.HTTP_201_CREATED)
def duplicate_quiz(quiz_id: int, data: QuizDuplicate, teacher: Teacher, db: DbSession):
    """New draft with the same settings and questions, without the attempts."""
    return quiz_service.duplicate_quiz(db, teacher, quiz_id, data)


# ---------------------------------------------------------------- questions (owner only)


@router.get("/{quiz_id}/questions", response_model=list[QuestionOut])
def list_questions(quiz_id: int, teacher: Teacher, db: DbSession):
    """Questions WITH their correct answers: only the quiz owner can see them."""
    return quiz_service.list_questions(db, teacher, quiz_id)


@router.post(
    "/{quiz_id}/questions", response_model=QuestionOut, status_code=status.HTTP_201_CREATED
)
def add_question(quiz_id: int, data: QuestionIn, teacher: Teacher, db: DbSession):
    return quiz_service.add_question(db, teacher, quiz_id, data)


@router.put("/{quiz_id}/questions/{question_id}", response_model=QuestionOut)
def update_question(
    quiz_id: int, question_id: int, data: QuestionIn, teacher: Teacher, db: DbSession
):
    return quiz_service.update_question(db, teacher, quiz_id, question_id, data)


@router.delete("/{quiz_id}/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question(quiz_id: int, question_id: int, teacher: Teacher, db: DbSession):
    quiz_service.delete_question(db, teacher, quiz_id, question_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- leaderboard & stats


@router.get("/{quiz_id}/leaderboard", response_model=LeaderboardOut)
def leaderboard(quiz_id: int, user: CurrentUser, db: DbSession):
    """Best attempt of each student, ranked by score then time taken."""
    return stats_service.leaderboard(db, user, quiz_id)


@router.get("/{quiz_id}/stats", response_model=QuizStatsOut)
def quiz_stats(quiz_id: int, teacher: Teacher, db: DbSession):
    return stats_service.quiz_stats(db, teacher, quiz_id)
