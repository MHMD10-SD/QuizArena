"""Populate the database with a realistic demo data set.

Usage (from backend/, after `alembic upgrade head`):
    python -m scripts.seed            # seeds only if the database is empty
    python -m scripts.seed --reset    # wipes every table first, then seeds

Demo accounts (password for all: QuizArena2026):
    admin@quizarena.app        (administrator: promotes students to teachers)
    enseignant@quizarena.app   (teacher)
    yasmine@quizarena.app      (student)
    karim@quizarena.app        (student)
    lina@quizarena.app         (student, no attempt yet: use it to demo a full quiz)
"""

import argparse
import random
import sys
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import Base, Difficulty, Question, QuestionSource, Quiz, User, UserRole
from app.schemas.attempt import AnswerIn, SubmitRequest
from app.services import attempt_service, import_service
from app.services.quiz_service import build_question

DEMO_PASSWORD = "QuizArena2026"
SAMPLES = Path(__file__).resolve().parent.parent / "samples"

USERS = [
    ("admin@quizarena.app", "Admin QuizArena", UserRole.ADMIN),
    ("enseignant@quizarena.app", "Mme Amina Haddad", UserRole.TEACHER),
    ("yasmine@quizarena.app", "Yasmine Belkacem", UserRole.STUDENT),
    ("karim@quizarena.app", "Karim Meziane", UserRole.STUDENT),
    ("lina@quizarena.app", "Lina Ait Ahmed", UserRole.STUDENT),
]

E, M, H = Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD

# (text, difficulty, explanation, [(choice, is_correct), ...])
PYTHON_QUESTIONS = [
    (
        "Quel mot-clé définit une fonction en Python ?",
        E,
        None,
        [("def", True), ("func", False), ("function", False), ("lambda", False)],
    ),
    (
        "Quel est le type de l'expression 3 / 2 en Python 3 ?",
        E,
        "La division / renvoie toujours un float.",
        [("float", True), ("int", False), ("str", False), ("decimal", False)],
    ),
    (
        "Quelle structure de données est immuable ?",
        E,
        None,
        [("tuple", True), ("list", False), ("dict", False), ("set", False)],
    ),
    (
        "Que renvoie len({'a': 1, 'b': 2}) ?",
        M,
        "len() d'un dictionnaire compte ses clés.",
        [("2", True), ("4", False), ("1", False), ("Une erreur", False)],
    ),
    (
        "Quelle instruction gère une exception ?",
        M,
        None,
        [
            ("try / except", True),
            ("catch / throw", False),
            ("if / else", False),
            ("do / while", False),
        ],
    ),
    (
        "Que produit [x * 2 for x in range(3)] ?",
        M,
        None,
        [("[0, 2, 4]", True), ("[2, 4, 6]", False), ("[0, 1, 2]", False), ("(0, 2, 4)", False)],
    ),
    (
        "Quel décorateur transforme une méthode en propriété ?",
        M,
        None,
        [
            ("@property", True),
            ("@staticmethod", False),
            ("@classmethod", False),
            ("@attribute", False),
        ],
    ),
    (
        "Que fait le GIL de CPython ?",
        H,
        "Le Global Interpreter Lock empêche deux threads d'exécuter du bytecode Python en même temps.",
        [
            ("Un seul thread exécute du bytecode à la fois", True),
            ("Il accélère les calculs sur GPU", False),
            ("Il gère la mémoire des listes", False),
            ("Il compile Python en C", False),
        ],
    ),
    (
        "Quelle est la complexité moyenne d'une recherche dans un dict ?",
        H,
        None,
        [("O(1)", True), ("O(n)", False), ("O(log n)", False), ("O(n²)", False)],
    ),
]


def wipe(db: Session) -> None:
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(delete(table))
    db.commit()


def create_users(db: Session, specs: list[tuple[str, str, UserRole]]) -> dict[str, User]:
    hashed = hash_password(DEMO_PASSWORD)
    users = {}
    for email, name, role in specs:
        user = User(email=email, full_name=name, hashed_password=hashed, role=role)
        db.add(user)
        users[email] = user
    db.commit()
    return users


def create_python_quiz(db: Session, teacher: User) -> Quiz:
    quiz = Quiz(
        owner_id=teacher.id,
        title="Python — les bases",
        description="Révision des fondamentaux de Python. 5 questions tirées au hasard "
        "(2 faciles, 2 moyennes, 1 difficile). Barème : +2 bonne réponse, -0,5 mauvaise réponse.",
        duration_seconds=5 * 60,
        points_correct=Decimal("2"),
        penalty_wrong=Decimal("0.5"),
        easy_count=2,
        medium_count=2,
        hard_count=1,
        max_attempts=2,
        is_published=True,
    )
    db.add(quiz)
    db.flush()
    for text, difficulty, explanation, choices in PYTHON_QUESTIONS:
        db.add(
            build_question(quiz.id, text, difficulty, explanation, choices, QuestionSource.MANUAL)
        )
    db.commit()
    return quiz


def create_imported_quiz(
    db: Session, teacher: User, title: str, description: str, sample: str, publish: bool
) -> Quiz:
    quiz = Quiz(
        owner_id=teacher.id,
        title=title,
        description=description,
        duration_seconds=10 * 60,
        points_correct=Decimal("1"),
        penalty_wrong=Decimal("0"),
        max_attempts=1,
        is_published=False,
    )
    db.add(quiz)
    db.commit()
    report = import_service.import_file(
        db, teacher, quiz.id, sample, (SAMPLES / sample).read_bytes()
    )
    print(
        f"  import {sample}: {report.imported_count} importées, "
        f"{report.rejected_count} rejetées sur {report.total_rows} lignes"
    )
    quiz.is_published = publish
    db.commit()
    return quiz


def simulate_attempt(
    db: Session,
    student: User,
    quiz: Quiz,
    *,
    days_ago: int,
    pattern: str,
    seconds_taken: int,
    rng: random.Random,
) -> None:
    """pattern: one letter per question, c=correct, w=wrong, u=unanswered (repeated)."""
    started = utcnow() - timedelta(days=days_ago, hours=rng.randint(1, 8))
    session, _ = attempt_service.start_attempt(db, student, quiz.id, now=started, rng=rng)
    answers = []
    for index, item in enumerate(session.questions):
        question = db.get(Question, item.question_id)
        mode = pattern[index % len(pattern)]
        if mode == "c":
            answers.append(
                AnswerIn(question_id=item.question_id, choice_id=question.correct_choice.id)
            )
        elif mode == "w":
            wrong = next(choice for choice in question.choices if not choice.is_correct)
            answers.append(AnswerIn(question_id=item.question_id, choice_id=wrong.id))
    attempt_service.submit_attempt(
        db,
        student,
        session.attempt_id,
        SubmitRequest(answers=answers),
        now=started + timedelta(seconds=seconds_taken),
    )


def seed(db: Session, specs: list[tuple[str, str, UserRole]] = USERS) -> None:
    rng = random.Random(2026)
    users = create_users(db, specs)
    teacher = users["enseignant@quizarena.app"]
    print(f"- {len(users)} utilisateurs créés")

    python_quiz = create_python_quiz(db, teacher)
    print(f"- quiz « {python_quiz.title} » ({len(PYTHON_QUESTIONS)} questions)")

    reseaux = create_imported_quiz(
        db,
        teacher,
        "Réseaux informatiques",
        "Notions essentielles de réseaux (questions importées depuis un CSV « sale »).",
        "questions_reseaux_sale.csv",
        publish=True,
    )
    print(f"- quiz « {reseaux.title} »")
    bdd = create_imported_quiz(
        db,
        teacher,
        "Bases de données (brouillon)",
        "Quiz en préparation (questions importées depuis un JSON « sale »).",
        "questions_bdd_sale.json",
        publish=False,
    )
    print(f"- quiz « {bdd.title} » (non publié)")

    yasmine, karim = users["yasmine@quizarena.app"], users["karim@quizarena.app"]
    simulate_attempt(
        db, yasmine, python_quiz, days_ago=3, pattern="ccccw", seconds_taken=190, rng=rng
    )
    simulate_attempt(
        db, karim, python_quiz, days_ago=2, pattern="cwcuc", seconds_taken=240, rng=rng
    )
    simulate_attempt(db, karim, reseaux, days_ago=1, pattern="ccwcc", seconds_taken=420, rng=rng)
    print("- 3 tentatives simulées (classements et statistiques déjà remplis)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed the QuizArena database")
    parser.add_argument("--reset", action="store_true", help="delete all data before seeding")
    parser.add_argument(
        "--no-admin",
        action="store_true",
        help="skip the demo admin (its password is public): use on a public deployment",
    )
    args = parser.parse_args()
    specs = [u for u in USERS if not (args.no_admin and u[2] is UserRole.ADMIN)]

    with SessionLocal() as db:
        if args.reset:
            wipe(db)
            print("Base vidée.")
        elif db.scalar(select(User.id).limit(1)) is not None:
            print(
                "La base contient déjà des données : rien à faire (utilisez --reset pour repartir de zéro)."
            )
            return 0
        seed(db, specs)

    print(f"\nTerminé. Mot de passe des comptes de démo : {DEMO_PASSWORD}")
    for email, _name, role in specs:
        print(f"  {role.value:<8} {email}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
