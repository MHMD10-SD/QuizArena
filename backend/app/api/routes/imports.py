from fastapi import APIRouter, File, UploadFile, status

from app.api.deps import DbSession, Teacher
from app.core.config import get_settings
from app.core.exceptions import BadRequestError
from app.schemas.imports import ImportReportOut, OpenTDBCategory, OpenTDBImportRequest
from app.services import import_service

router = APIRouter(tags=["Import de questions"])


@router.post(
    "/quizzes/{quiz_id}/imports/file",
    response_model=ImportReportOut,
    status_code=status.HTTP_201_CREATED,
)
def import_file(quiz_id: int, teacher: Teacher, db: DbSession, file: UploadFile = File(...)):
    """Bulk import from a (possibly dirty) .csv or .json file. Returns the rejection report."""
    limit = get_settings().max_import_file_bytes
    content = file.file.read(limit + 1)
    if len(content) > limit:
        raise BadRequestError(
            f"Fichier trop volumineux (maximum {limit // 1000} Ko).",
            "file_too_large",
            {"max_kb": limit // 1000},
        )
    return import_service.import_file(db, teacher, quiz_id, file.filename, content)


@router.post(
    "/quizzes/{quiz_id}/imports/opentdb",
    response_model=ImportReportOut,
    status_code=status.HTTP_201_CREATED,
)
def import_opentdb(quiz_id: int, request: OpenTDBImportRequest, teacher: Teacher, db: DbSession):
    """Import tech questions from the free Open Trivia DB API."""
    return import_service.import_from_opentdb(db, teacher, quiz_id, request)


@router.get("/quizzes/{quiz_id}/imports", response_model=list[ImportReportOut])
def list_imports(quiz_id: int, teacher: Teacher, db: DbSession):
    return import_service.list_reports(db, teacher, quiz_id)


@router.get("/opentdb/categories", response_model=list[OpenTDBCategory])
def opentdb_categories(_teacher: Teacher):
    return import_service.list_opentdb_categories()
