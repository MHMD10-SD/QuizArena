"""Robust line-by-line parsing and cleaning of "dirty" CSV / JSON question files.

Whole-file problems (empty file, unreadable JSON, missing columns...) raise ImportFormatError.
Row-level problems never stop the import: the row is rejected with a human-readable reason
and the remaining rows are still processed.

CSV format (header names are case/accent-insensitive, ',' ';' TAB or '|' separators):
    question ; choice_a ; choice_b ; [choice_c ... choice_f] ; correct ; [difficulty] ; [explanation]
    - correct: a letter (A-F), a 1-based number, or the exact text of the right choice
    - difficulty: easy/medium/hard or facile/moyen/difficile (empty -> medium)
    - texts may contain `inline code` and ``` code blocks ``` (domain/rich_text.py)

JSON format: a list (or {"questions": [...]}) of objects:
    {"question": "...", "choices": ["..", ".."], "answer": "B" | 2 | "text",
     "difficulty": "hard", "explanation": "..."}
    or "answer_index": 0-based integer instead of "answer".
"""

import csv
import io
import json
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from app.domain.rich_text import clean_rich_text, comparison_key, has_code
from app.domain.rich_text import collapse as clean_text
from app.models.enums import Difficulty

MAX_QUESTION_LENGTH = 1000
MAX_CHOICE_LENGTH = 500
MAX_EXPLANATION_LENGTH = 2000
MIN_CHOICES = 2
MAX_CHOICES = 6
CHOICE_LETTERS = "ABCDEF"
REPORT_CONTENT_MAX = 300


class ImportFormatError(Exception):
    """The file as a whole cannot be processed.

    `code` + `params` let the frontend show the message in the user's language;
    the French message is kept as a readable fallback.
    """

    def __init__(self, message: str, code: str, **params: Any):
        super().__init__(message)
        self.code = code
        self.params = params


@dataclass(frozen=True)
class Problem:
    """Why a row is rejected: a stable code, its parameters and a French fallback message."""

    code: str
    message: str
    params: dict = field(default_factory=dict)


@dataclass(frozen=True)
class CleanQuestion:
    text: str
    choices: tuple[str, ...]
    correct_index: int
    difficulty: Difficulty
    explanation: str | None = None


@dataclass(frozen=True)
class RejectedRow:
    line: int
    reason: str  # French fallback message
    content: str
    code: str = "invalid_row"  # translated by the frontend
    params: dict = field(default_factory=dict)


@dataclass
class ParseResult:
    total_rows: int = 0
    accepted: list[tuple[int, CleanQuestion]] = field(default_factory=list)
    rejected: list[RejectedRow] = field(default_factory=list)


# --------------------------------------------------------------------------- text cleaning


def strip_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def dedupe_key(text: str) -> str:
    """Key used to detect duplicate questions: case, accents and spacing are ignored, except
    when the question contains code (indentation and case matter there)."""
    if has_code(text):
        return clean_rich_text(text)
    return strip_accents(clean_text(text)).casefold()


def normalize_header(value: str) -> str:
    text = strip_accents(clean_text(value)).lower()
    text = re.sub(r"[\s\-.]+", "_", text)
    return text.strip("_")


# --------------------------------------------------------------------------- field parsing

_DIFFICULTY_ALIASES: dict[str, Difficulty] = {
    "easy": Difficulty.EASY,
    "facile": Difficulty.EASY,
    "simple": Difficulty.EASY,
    "e": Difficulty.EASY,
    "1": Difficulty.EASY,
    "medium": Difficulty.MEDIUM,
    "moyen": Difficulty.MEDIUM,
    "moyenne": Difficulty.MEDIUM,
    "normal": Difficulty.MEDIUM,
    "intermediate": Difficulty.MEDIUM,
    "intermediaire": Difficulty.MEDIUM,
    "m": Difficulty.MEDIUM,
    "2": Difficulty.MEDIUM,
    "hard": Difficulty.HARD,
    "difficile": Difficulty.HARD,
    "dur": Difficulty.HARD,
    "h": Difficulty.HARD,
    "3": Difficulty.HARD,
}


def parse_difficulty(raw: Any) -> Difficulty | None:
    """Return the difficulty, MEDIUM when empty, or None when the value is not recognised."""
    value = strip_accents(clean_text(raw)).casefold()
    if not value:
        return Difficulty.MEDIUM
    return _DIFFICULTY_ALIASES.get(value)


def resolve_correct_slot(raw: str, slots: Sequence[str]) -> int | Problem:
    """Map the 'correct' cell to a slot index. Returns a Problem on failure."""
    value = clean_rich_text(raw)
    if not value:
        return Problem("answer_missing", "Bonne réponse manquante")

    key = comparison_key(value)
    text_match = next(
        (i for i, choice in enumerate(slots) if choice and comparison_key(choice) == key), None
    )
    shown = value[:60]

    if len(value) == 1 and value.upper() in CHOICE_LETTERS:
        slot = CHOICE_LETTERS.index(value.upper())
        if slot >= len(slots):
            return Problem(
                "answer_no_column",
                f"La bonne réponse « {value} » ne correspond à aucune colonne de choix",
                {"value": value},
            )
    elif value.isdigit():
        # "2" may be a choice number (1-based) or the text of a choice ("443" for a port...).
        index = int(value) - 1
        index_slot = index if 0 <= index < len(slots) and slots[index] else None
        if index_slot is not None and text_match is not None and index_slot != text_match:
            return Problem(
                "answer_ambiguous",
                f"Bonne réponse ambiguë « {value} » : numéro de choix ou texte d'un choix ?",
                {"value": value},
            )
        if index_slot is not None:
            return index_slot
        if text_match is not None:
            return text_match
        if 0 <= index < len(slots):
            return Problem(
                "answer_empty_choice",
                f"La bonne réponse n° {value} désigne un choix vide",
                {"value": value},
            )
        return Problem(
            "answer_out_of_range",
            f"La bonne réponse « {shown} » n'est ni un numéro de choix (1 à {len(slots)}) "
            "ni le texte d'un choix",
            {"value": shown, "max": len(slots)},
        )
    else:
        if text_match is None:
            return Problem(
                "answer_no_match",
                f"La bonne réponse « {shown} » ne correspond à aucun choix",
                {"value": shown},
            )
        slot = text_match

    if not slots[slot]:
        return Problem(
            "answer_empty_choice",
            f"La bonne réponse « {value} » désigne un choix vide",
            {"value": value},
        )
    return slot


def validate_entry(
    line: int,
    content: str,
    question: Any,
    slots: Sequence[Any],
    correct: Any,
    difficulty: Any,
    explanation: Any,
    seen: dict[str, int],
    existing_keys: set[str],
) -> CleanQuestion | RejectedRow:
    """Clean and validate one question. `seen` tracks keys already accepted from this file."""

    def reject(problem: Problem) -> RejectedRow:
        return RejectedRow(
            line=line,
            reason=problem.message,
            content=content[:REPORT_CONTENT_MAX],
            code=problem.code,
            params=problem.params,
        )

    text = clean_rich_text(question)
    if not text:
        return reject(Problem("missing_question", "Énoncé de la question manquant"))
    if len(text) > MAX_QUESTION_LENGTH:
        return reject(
            Problem(
                "question_too_long",
                f"Énoncé trop long (plus de {MAX_QUESTION_LENGTH} caractères)",
                {"max": MAX_QUESTION_LENGTH},
            )
        )

    cleaned_slots = [clean_rich_text(slot) for slot in slots]
    non_empty = [slot for slot in cleaned_slots if slot]
    if len(non_empty) < MIN_CHOICES:
        return reject(
            Problem(
                "too_few_choices",
                f"Au moins {MIN_CHOICES} choix non vides sont requis",
                {"min": MIN_CHOICES},
            )
        )
    if len(non_empty) > MAX_CHOICES:
        return reject(
            Problem(
                "too_many_choices", f"Trop de choix (maximum {MAX_CHOICES})", {"max": MAX_CHOICES}
            )
        )
    too_long = next((slot for slot in non_empty if len(slot) > MAX_CHOICE_LENGTH), None)
    if too_long is not None:
        return reject(
            Problem(
                "choice_too_long",
                f"Un choix dépasse {MAX_CHOICE_LENGTH} caractères",
                {"max": MAX_CHOICE_LENGTH},
            )
        )

    folded: dict[str, str] = {}
    for slot in non_empty:
        key = comparison_key(slot)
        if key in folded:
            return reject(
                Problem(
                    "duplicate_choice", f"Choix en double : « {slot[:60]} »", {"choice": slot[:60]}
                )
            )
        folded[key] = slot

    slot_or_error = resolve_correct_slot("" if correct is None else str(correct), cleaned_slots)
    if isinstance(slot_or_error, Problem):
        return reject(slot_or_error)
    correct_index = sum(1 for slot in cleaned_slots[:slot_or_error] if slot)

    parsed_difficulty = parse_difficulty(difficulty)
    if parsed_difficulty is None:
        shown = clean_text(difficulty)[:30]
        return reject(
            Problem(
                "unknown_difficulty",
                f"Difficulté inconnue « {shown} » "
                "(attendu : easy/medium/hard ou facile/moyen/difficile)",
                {"value": shown},
            )
        )

    clean_explanation = clean_rich_text(explanation) or None
    if clean_explanation and len(clean_explanation) > MAX_EXPLANATION_LENGTH:
        return reject(
            Problem(
                "explanation_too_long",
                f"Explication trop longue (plus de {MAX_EXPLANATION_LENGTH} caractères)",
                {"max": MAX_EXPLANATION_LENGTH},
            )
        )

    key = dedupe_key(text)
    if key in existing_keys:
        return reject(Problem("already_in_quiz", "Question déjà présente dans le quiz"))
    if key in seen:
        return reject(
            Problem("duplicate_in_file", f"Doublon de la ligne {seen[key]}", {"line": seen[key]})
        )
    seen[key] = line

    return CleanQuestion(
        text=text,
        choices=tuple(non_empty),
        correct_index=correct_index,
        difficulty=parsed_difficulty,
        explanation=clean_explanation,
    )


def _record(result: ParseResult, line: int, outcome: CleanQuestion | RejectedRow) -> None:
    if isinstance(outcome, RejectedRow):
        result.rejected.append(outcome)
    else:
        result.accepted.append((line, outcome))


# --------------------------------------------------------------------------- decoding


def decode_bytes(data: bytes) -> str:
    if not data or not data.strip():
        raise ImportFormatError("Le fichier est vide.", "empty_file")
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        try:
            return data.decode("utf-16")
        except UnicodeDecodeError as exc:
            raise ImportFormatError("Encodage UTF-16 invalide.", "bad_encoding") from exc
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("latin-1")


# --------------------------------------------------------------------------- CSV

_QUESTION_HEADERS = {"question", "enonce", "texte", "text", "intitule", "libelle"}
_CORRECT_HEADERS = {
    "correct",
    "answer",
    "correct_answer",
    "bonne_reponse",
    "reponse",
    "reponse_correcte",
    "solution",
    "right_answer",
}
_DIFFICULTY_HEADERS = {"difficulty", "difficulte", "niveau", "level"}
_EXPLANATION_HEADERS = {"explanation", "explication", "feedback"}
_CHOICE_HEADER = re.compile(
    r"^(?:choice|choix|option|opt|answer|reponse|proposition)?_?([a-f1-6])$"
)


@dataclass(frozen=True)
class ColumnMap:
    question: int
    choices: tuple[int, ...]
    correct: int
    difficulty: int | None
    explanation: int | None


def map_columns(header: Sequence[str]) -> ColumnMap:
    question = correct = difficulty = explanation = None
    choices: dict[int, int] = {}

    for index, raw in enumerate(header):
        name = normalize_header(raw)
        if not name:
            continue
        if name in _QUESTION_HEADERS and question is None:
            question = index
        elif name in _CORRECT_HEADERS and correct is None:
            correct = index
        elif name in _DIFFICULTY_HEADERS and difficulty is None:
            difficulty = index
        elif name in _EXPLANATION_HEADERS and explanation is None:
            explanation = index
        else:
            match = _CHOICE_HEADER.match(name)
            if match:
                token = match.group(1)
                slot = int(token) - 1 if token.isdigit() else "abcdef".index(token)
                if slot in choices:
                    raise ImportFormatError(
                        f"Colonne de choix en double : « {raw} »", "duplicate_column", column=raw
                    )
                choices[slot] = index

    missing = []
    if question is None:
        missing.append("question")
    if len(choices) < MIN_CHOICES:
        missing.append("choice_a, choice_b")
    if correct is None:
        missing.append("correct")
    if missing:
        raise ImportFormatError(
            "Colonnes obligatoires manquantes : " + ", ".join(missing),
            "missing_columns",
            columns=", ".join(missing),
        )

    expected_slots = list(range(len(choices)))
    if sorted(choices) != expected_slots:
        raise ImportFormatError(
            "Les colonnes de choix doivent se suivre (A, B, C...) sans trou.", "choice_columns_gap"
        )

    return ColumnMap(
        question=question,
        choices=tuple(choices[slot] for slot in expected_slots),
        correct=correct,
        difficulty=difficulty,
        explanation=explanation,
    )


def detect_delimiter(text: str) -> str:
    first_line = next((line for line in text.splitlines() if line.strip()), "")
    counts = {delimiter: first_line.count(delimiter) for delimiter in (";", ",", "\t", "|")}
    best = max(counts, key=lambda d: counts[d])
    return best if counts[best] > 0 else ","


def parse_csv(
    data: bytes, *, max_rows: int = 1000, existing_keys: set[str] | None = None
) -> ParseResult:
    text = decode_bytes(data)
    delimiter = detect_delimiter(text)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    existing_keys = existing_keys or set()
    result = ParseResult()
    seen: dict[str, int] = {}

    try:
        header = None
        for row in reader:
            if any(cell.strip() for cell in row):
                header = row
                break
        if header is None:
            raise ImportFormatError("Le fichier ne contient aucune ligne d'en-tête.", "no_header")
        columns = map_columns(header)
        width = len(header)

        for row in reader:
            line = reader.line_num
            if not any(cell.strip() for cell in row):
                continue
            result.total_rows += 1
            if result.total_rows > max_rows:
                raise ImportFormatError(
                    f"Trop de lignes : maximum {max_rows} questions par import.",
                    "too_many_rows",
                    max=max_rows,
                )

            content = delimiter.join(row)
            if len(row) > width and any(cell.strip() for cell in row[width:]):
                result.rejected.append(
                    RejectedRow(
                        line=line,
                        reason=f"Nombre de colonnes incorrect ({len(row)} au lieu de {width}) "
                        "— séparateur non protégé par des guillemets ?",
                        content=content[:REPORT_CONTENT_MAX],
                        code="wrong_column_count",
                        params={"found": len(row), "expected": width},
                    )
                )
                continue

            def cell(index: int | None, row=row) -> str:
                return row[index] if index is not None and index < len(row) else ""

            outcome = validate_entry(
                line=line,
                content=content,
                question=cell(columns.question),
                slots=[cell(i) for i in columns.choices],
                correct=cell(columns.correct),
                difficulty=cell(columns.difficulty),
                explanation=cell(columns.explanation),
                seen=seen,
                existing_keys=existing_keys,
            )
            _record(result, line, outcome)
    except csv.Error as exc:
        raise ImportFormatError(
            f"CSV illisible (ligne {reader.line_num}) : {exc}",
            "unreadable_csv",
            line=reader.line_num,
        ) from exc

    if result.total_rows == 0:
        raise ImportFormatError(
            "Le fichier ne contient aucune question après l'en-tête.", "no_questions"
        )
    return result


# --------------------------------------------------------------------------- JSON


def _first_present(item: dict, *keys: str) -> Any:
    for key in keys:
        if key in item:
            return item[key]
    return None


def parse_json(
    data: bytes, *, max_rows: int = 1000, existing_keys: set[str] | None = None
) -> ParseResult:
    text = decode_bytes(data)
    try:
        payload = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ImportFormatError(
            f"JSON invalide (ligne {exc.lineno}) : {exc.msg}", "invalid_json", line=exc.lineno
        ) from exc

    if isinstance(payload, dict) and isinstance(payload.get("questions"), list):
        items = payload["questions"]
    elif isinstance(payload, list):
        items = payload
    else:
        raise ImportFormatError(
            'Le JSON doit être une liste de questions ou un objet {"questions": [...]}.',
            "json_not_list",
        )
    if not items:
        raise ImportFormatError("Le fichier ne contient aucune question.", "no_questions")
    if len(items) > max_rows:
        raise ImportFormatError(
            f"Trop de questions : maximum {max_rows} par import.", "too_many_rows", max=max_rows
        )

    existing_keys = existing_keys or set()
    result = ParseResult(total_rows=len(items))
    seen: dict[str, int] = {}

    for line, item in enumerate(items, start=1):
        content = json.dumps(item, ensure_ascii=False)
        if not isinstance(item, dict):
            result.rejected.append(
                RejectedRow(
                    line,
                    "L'élément n'est pas un objet JSON",
                    content[:REPORT_CONTENT_MAX],
                    code="not_an_object",
                )
            )
            continue

        choices = _first_present(item, "choices", "options", "choix")
        if not isinstance(choices, list):
            result.rejected.append(
                RejectedRow(
                    line,
                    "« choices » doit être une liste de textes",
                    content[:REPORT_CONTENT_MAX],
                    code="choices_not_list",
                )
            )
            continue
        if any(isinstance(choice, dict | list | bool) for choice in choices):
            result.rejected.append(
                RejectedRow(
                    line,
                    "Chaque choix doit être un texte",
                    content[:REPORT_CONTENT_MAX],
                    code="choice_not_text",
                )
            )
            continue

        if "answer_index" in item:
            index = item["answer_index"]
            if isinstance(index, bool) or not isinstance(index, int) or index < 0:
                result.rejected.append(
                    RejectedRow(
                        line,
                        "« answer_index » doit être un entier positif (0 = premier choix)",
                        content[:REPORT_CONTENT_MAX],
                        code="invalid_answer_index",
                    )
                )
                continue
            correct: Any = str(index + 1)
        else:
            correct = _first_present(item, "answer", "correct", "correct_answer")
            if isinstance(correct, bool | dict | list):
                correct = None
            elif isinstance(correct, float) and correct.is_integer():
                correct = str(int(correct))
            elif correct is not None:
                correct = str(correct)

        outcome = validate_entry(
            line=line,
            content=content,
            question=_first_present(item, "question", "text", "enonce"),
            slots=choices,
            correct=correct,
            difficulty=_first_present(item, "difficulty", "difficulte", "niveau", "level"),
            explanation=_first_present(item, "explanation", "explication"),
            seen=seen,
            existing_keys=existing_keys,
        )
        _record(result, line, outcome)

    return result


# --------------------------------------------------------------------------- generic rows


def validate_rows(
    rows: Sequence[dict[str, Any]], *, existing_keys: set[str] | None = None
) -> ParseResult:
    """Validate already-structured rows (used for Open Trivia DB results).

    Each row: {"question", "choices" (list), "correct_index" (0-based), "difficulty"}.
    """
    existing_keys = existing_keys or set()
    result = ParseResult(total_rows=len(rows))
    seen: dict[str, int] = {}
    for line, row in enumerate(rows, start=1):
        outcome = validate_entry(
            line=line,
            content=json.dumps(row, ensure_ascii=False),
            question=row.get("question"),
            slots=row.get("choices", []),
            correct=str(row.get("correct_index", -1) + 1),
            difficulty=row.get("difficulty"),
            explanation=row.get("explanation"),
            seen=seen,
            existing_keys=existing_keys,
        )
        _record(result, line, outcome)
    return result
