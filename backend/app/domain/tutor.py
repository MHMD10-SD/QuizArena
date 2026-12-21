"""AI tutor: what the model is told about the student's graded attempt (pure functions).

The tutor only becomes available once the correct answers are visible on the result page, so
giving it the correction reveals nothing the student cannot already see there.
"""

from collections.abc import Sequence
from dataclasses import dataclass

from app.schemas.attempt import AttemptResult

LANGUAGE_NAMES = {"fr": "French", "en": "English"}
LETTERS = "ABCDEF"


@dataclass(frozen=True)
class Turn:
    role: str  # "user" | "assistant"
    content: str


def _format_number(value: float) -> str:
    return f"{value:g}"


def describe_attempt(result: AttemptResult) -> str:
    """Plain-text summary of the graded attempt, question by question."""
    lines = [
        f"Quiz: {result.quiz_title}",
        f"Student: {result.student_name}",
        f"Score: {_format_number(result.score)} / {_format_number(result.max_score)} "
        f"({result.correct_count} correct, {result.wrong_count} wrong, "
        f"{result.unanswered_count} unanswered)",
        f"Status: {result.status.value}"
        + (
            " (time ran out; only answers saved in time were graded)"
            if result.status.value == "expired"
            else ""
        ),
        "",
    ]
    for item in result.items:
        lines.append(f"Question {item.position} ({item.difficulty.value}): {item.text}")
        for index, choice in enumerate(item.choices):
            marks = []
            if choice.is_correct:
                marks.append("correct answer")
            if choice.selected:
                marks.append("student's answer")
            suffix = f"  <- {', '.join(marks)}" if marks else ""
            lines.append(f"  {LETTERS[index]}. {choice.text}{suffix}")
        if item.is_correct is None:
            outcome = "not answered"
        else:
            outcome = "correct" if item.is_correct else "wrong"
        lines.append(f"  Result: {outcome} ({_format_number(item.points_awarded)} points)")
        if item.explanation:
            lines.append(f"  Teacher's explanation: {item.explanation}")
        lines.append("")
    return "\n".join(lines).rstrip()


def build_system_prompt(result: AttemptResult, language: str) -> str:
    language_name = LANGUAGE_NAMES.get(language, "French")
    return (
        "You are QuizArena's tutor. A student has just finished a timed multiple-choice quiz "
        "and wants to discuss the results with you.\n\n"
        "How to help:\n"
        "- Explain why the correct answer is right and, when the student was wrong, why their "
        "choice was a reasonable mistake and what to remember next time.\n"
        '- Refer to questions by their number ("Question 2") so the student can follow.\n'
        "- Be encouraging and concrete. Keep answers short (a few short paragraphs or a list) "
        "unless the student asks for more detail.\n"
        "- When asked how to improve, suggest what to review, based on the questions they missed.\n"
        "- Stay on this quiz, its subject and study advice. Politely decline unrelated requests.\n"
        "- If a question or its expected answer looks wrong to you, say so honestly and suggest "
        "checking with the teacher.\n"
        f"- Reply in the language the student writes in. If unclear, reply in {language_name}.\n"
        "- Use plain text with simple lists; no tables.\n\n"
        "The student's graded attempt:\n\n"
        f"{describe_attempt(result)}"
    )


def trim_history(turns: Sequence[Turn], max_messages: int) -> list[Turn]:
    """Keep the most recent messages, starting on a user turn (the API requires it)."""
    if max_messages < 1:
        raise ValueError("max_messages must be at least 1")
    recent = list(turns[-max_messages:])
    while recent and recent[0].role != "user":
        recent.pop(0)
    return recent
