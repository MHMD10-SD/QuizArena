from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ImportReport


def add(db: Session, report: ImportReport) -> ImportReport:
    db.add(report)
    db.flush()
    return report


def list_for_quiz(db: Session, quiz_id: int) -> Sequence[ImportReport]:
    return db.scalars(
        select(ImportReport)
        .where(ImportReport.quiz_id == quiz_id)
        .order_by(ImportReport.created_at.desc(), ImportReport.id.desc())
    ).all()
