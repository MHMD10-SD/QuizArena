from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import Difficulty, ImportSource


class RejectedRowOut(BaseModel):
    line: int
    reason: str  # French fallback message
    content: str
    code: str = "invalid_row"  # stable reason code, translated by the frontend
    params: dict[str, Any] = Field(default_factory=dict)


class ImportReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    quiz_id: int
    source: ImportSource
    filename: str | None
    total_rows: int
    imported_count: int
    rejected_count: int
    rejected_rows: list[RejectedRowOut]
    created_at: datetime


class OpenTDBImportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: int = Field(default=10, ge=1, le=50)
    category: int | None = None
    difficulty: Difficulty | None = None


class OpenTDBCategory(BaseModel):
    id: int
    name: str
