"""Bulk import of questions (dirty CSV/JSON files and Open Trivia DB) with a rejection report."""

from dataclasses import asdict
from pathlib import PurePath

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, UnprocessableError
from app.domain.import_parser import (
    ImportFormatError,
    ParseResult,
    dedupe_key,
    parse_csv,
    parse_json,
    validate_rows,
)
from app.models import ImportReport, ImportSource, QuestionSource, User
from app.repositories import import_repo, quiz_repo
from app.schemas.imports import ImportReportOut, OpenTDBCategory, OpenTDBImportRequest
from app.services import opentdb_client
from app.services.quiz_service import build_question, get_owned_quiz

_QUESTION_SOURCE = {
    ImportSource.CSV: QuestionSource.CSV,
    ImportSource.JSON: QuestionSource.JSON,
    ImportSource.OPENTDB: QuestionSource.OPENTDB,
}


def _existing_keys(db: Session, quiz_id: int) -> set[str]:
    return {dedupe_key(text) for text in quiz_repo.list_question_texts(db, quiz_id)}


def _persist(
    db: Session,
    teacher: User,
    quiz_id: int,
    source: ImportSource,
    filename: str | None,
    result: ParseResult,
) -> ImportReportOut:
    for _line, question in result.accepted:
        db.add(
            build_question(
                quiz_id,
                question.text,
                question.difficulty,
                question.explanation,
                [
                    (text, index == question.correct_index)
                    for index, text in enumerate(question.choices)
                ],
                _QUESTION_SOURCE[source],
            )
        )
    report = ImportReport(
        quiz_id=quiz_id,
        created_by_id=teacher.id,
        source=source,
        filename=filename,
        total_rows=result.total_rows,
        imported_count=len(result.accepted),
        rejected_count=len(result.rejected),
        rejected_rows=[asdict(row) for row in result.rejected],
    )
    import_repo.add(db, report)
    db.commit()
    return ImportReportOut.model_validate(report)


def import_file(
    db: Session, teacher: User, quiz_id: int, filename: str | None, content: bytes
) -> ImportReportOut:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    settings = get_settings()

    if len(content) > settings.max_import_file_bytes:
        raise BadRequestError(
            f"Fichier trop volumineux (maximum {settings.max_import_file_bytes // 1000} Ko).",
            "file_too_large",
            {"max_kb": settings.max_import_file_bytes // 1000},
        )
    safe_name = PurePath(filename or "").name[:255] or None
    extension = PurePath(safe_name or "").suffix.lower()
    if extension == ".csv":
        source, parser = ImportSource.CSV, parse_csv
    elif extension == ".json":
        source, parser = ImportSource.JSON, parse_json
    else:
        raise BadRequestError(
            "Format non supporté : envoyez un fichier .csv ou .json.", "unsupported_file_type"
        )

    try:
        result = parser(
            content,
            max_rows=settings.max_import_rows,
            existing_keys=_existing_keys(db, quiz.id),
        )
    except ImportFormatError as exc:
        raise UnprocessableError(
            str(exc), "invalid_import_file", {"reason": exc.code, **exc.params}
        ) from exc

    return _persist(db, teacher, quiz.id, source, safe_name, result)


def import_from_opentdb(
    db: Session, teacher: User, quiz_id: int, request: OpenTDBImportRequest
) -> ImportReportOut:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    rows = opentdb_client.fetch_questions(request.amount, request.category, request.difficulty)
    result = validate_rows(rows, existing_keys=_existing_keys(db, quiz.id))
    return _persist(db, teacher, quiz.id, ImportSource.OPENTDB, None, result)


def list_reports(db: Session, teacher: User, quiz_id: int) -> list[ImportReportOut]:
    quiz = get_owned_quiz(db, teacher, quiz_id)
    return [ImportReportOut.model_validate(r) for r in import_repo.list_for_quiz(db, quiz.id)]


def list_opentdb_categories() -> list[OpenTDBCategory]:
    return [OpenTDBCategory(id=key, name=name) for key, name in opentdb_client.CATEGORIES.items()]
