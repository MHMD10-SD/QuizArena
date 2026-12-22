from datetime import UTC, datetime

import pytest

from app.domain.tutor import Turn, build_system_prompt, describe_attempt, trim_history
from app.models.enums import AttemptStatus, Difficulty
from app.schemas.attempt import AttemptResult, CorrectionChoice, CorrectionItem

NOW = datetime(2026, 1, 10, 9, 0, tzinfo=UTC)


def make_result(status=AttemptStatus.SUBMITTED) -> AttemptResult:
    return AttemptResult(
        attempt_id=1,
        quiz_id=1,
        quiz_title="Réseaux",
        student_id=5,
        teacher_id=1,
        teacher_name="Prof",
        student_name="Lina",
        status=status,
        started_at=NOW,
        deadline_at=NOW,
        submitted_at=NOW,
        time_taken_seconds=60,
        score=1.5,
        max_score=4,
        correct_count=1,
        wrong_count=1,
        unanswered_count=0,
        items=[
            CorrectionItem(
                question_id=10,
                position=1,
                text="Port HTTPS ?",
                difficulty=Difficulty.EASY,
                explanation="HTTPS utilise 443.",
                choices=[
                    CorrectionChoice(id=1, text="80", is_correct=False, selected=True),
                    CorrectionChoice(id=2, text="443", is_correct=True, selected=False),
                ],
                selected_choice_id=1,
                is_correct=False,
                points_awarded=-0.5,
            ),
            CorrectionItem(
                question_id=11,
                position=2,
                text="Protocole DHCP ?",
                difficulty=Difficulty.MEDIUM,
                explanation=None,
                choices=[
                    CorrectionChoice(id=3, text="Adresses IP", is_correct=True, selected=True),
                    CorrectionChoice(id=4, text="Noms", is_correct=False, selected=False),
                ],
                selected_choice_id=3,
                is_correct=True,
                points_awarded=2,
            ),
        ],
    )


def test_attempt_description_marks_correct_and_chosen_answers():
    text = describe_attempt(make_result())
    assert "Score: 1.5 / 4 (1 correct, 1 wrong, 0 unanswered)" in text
    assert "A. 80  <- student's answer" in text
    assert "B. 443  <- correct answer" in text
    assert "A. Adresses IP  <- correct answer, student's answer" in text
    assert "Result: wrong (-0.5 points)" in text
    assert "Teacher's explanation: HTTPS utilise 443." in text


def test_expired_attempts_are_explained_to_the_model():
    assert "time ran out" in describe_attempt(make_result(AttemptStatus.EXPIRED))


@pytest.mark.parametrize(
    ("language", "expected"), [("en", "English"), ("fr", "French"), ("xx", "French")]
)
def test_system_prompt_language_fallback(language, expected):
    prompt = build_system_prompt(make_result(), language)
    assert f"If unclear, reply in {expected}." in prompt
    assert "Quiz: Réseaux" in prompt


def test_trim_history_keeps_recent_messages_and_starts_with_user():
    turns = [Turn("user" if i % 2 == 0 else "assistant", f"m{i}") for i in range(7)]
    trimmed = trim_history(turns, 4)
    assert [t.content for t in trimmed] == ["m4", "m5", "m6"]  # "m3" (assistant) dropped
    assert trimmed[0].role == "user"
    assert trim_history(turns, 100) == turns
    with pytest.raises(ValueError):
        trim_history(turns, 0)
