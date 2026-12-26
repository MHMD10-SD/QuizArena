"""AI help during the quiz: what the model is told, and what never reaches the student."""

import pytest

from app.domain.exam_help import REFUSALS, QuizRules, build_help_prompt, reveals_a_choice

RULES = QuizRules("Python", 600, 2, 0.5, 5)
QUESTION = "Que vaut len([1, 2, 3]) en Python ?"
CHOICES = ["3", "2", "Une erreur", "`None`"]


def test_the_prompt_has_the_question_and_the_rules():
    prompt = build_help_prompt(RULES, 4, QUESTION, "en")
    assert f"<question>\n{QUESTION}\n</question>" in prompt
    assert "Question 4" in prompt
    assert "5 questions in 10 minutes" in prompt
    assert "Correct: +2 points. Wrong: -0.5 points." in prompt
    assert "reply in English" in prompt


def test_no_penalty_is_not_written_minus_zero():
    assert "Wrong: 0 points." in build_help_prompt(QuizRules("Q", 60, 1, 0, 1), 1, "?", "fr")


@pytest.mark.parametrize(
    "reply",
    [
        "Le résultat est une ERREUR.",  # case
        "Python renvoie None ici.",  # code marks
        "C'est une\n erreur.",  # spacing
        "La réponse B est la bonne.",
        "Choisissez la réponse : C.",
        "Pick option A.",
        "The answer is D.",
    ],
)
def test_replies_that_point_at_an_answer_are_caught(reply):
    assert reveals_a_choice(reply, QUESTION, CHOICES)


@pytest.mark.parametrize(
    "reply",
    [
        "La question demande la valeur renvoyée par la fonction len.",
        "Une liste contient des éléments, par exemple 3 ou 2.",  # both already in the question
        "Cette réponse a besoin d'une lecture attentive.",
        "Le mot « Nonette » n'a rien à voir.",  # part of a longer word
        *REFUSALS.values(),
    ],
)
def test_explanations_pass(reply):
    assert not reveals_a_choice(reply, QUESTION, CHOICES)


def test_right_and_wrong_answers_are_blocked_alike():
    """Otherwise "write the word X" would tell a student whether X is the right answer."""
    question, choices = "Quelle est la capitale de l'Algérie ?", ["Alger", "Oran", "Constantine"]
    for word in choices:
        assert reveals_a_choice(f"Voici le mot : {word.lower()}", question, choices)


@pytest.mark.parametrize(
    ("choice", "reply"),
    [
        ("@property", "En anglais, cela se dit property."),
        ("try / except", "Pensez à try...except."),
        ("[0, 2, 4]", "On obtient 0, 2 puis 4... pardon : 0,2,4"),
        ("==", "Utilisez l'opérateur == pour comparer."),
        ("3.5", "Cela donne 3.5 !"),
    ],
)
def test_symbols_around_an_answer_do_not_hide_it(choice, reply):
    assert reveals_a_choice(reply, "Quel est le bon choix ?", [choice, "autre chose"])


def test_symbols_are_not_found_inside_others():
    assert not reveals_a_choice("Avec x === y ou x=y", "Quel opérateur ?", ["==", "="])


def test_accents_do_not_hide_an_answer():
    assert reveals_a_choice("On parle de l’hérédité", "?", ["L'heredite"])
    assert not reveals_a_choice("Bonjour", "?", ["``"])  # nothing left to look for
