"""scripts.create_admin: the only way (with make_admin) to get an administrator."""

import pytest

from app.models import UserRole
from scripts.create_admin import AdminCreationError, create_admin
from tests.conftest import register

STRONG = "Granite-Owl-4821"


def login(client, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_creates_an_admin_who_can_log_in_and_reach_admin_pages(client, session_factory):
    with session_factory() as db:
        user = create_admin(db, "Gestion@QuizArena.app", "Gestion QuizArena", STRONG)
        assert user.role is UserRole.ADMIN
        assert user.email == "gestion@quizarena.app"
        assert user.hashed_password != STRONG

    response = login(client, "gestion@quizarena.app", STRONG)
    assert response.status_code == 200
    token = response.json()["access_token"]
    users = client.get("/api/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert users.status_code == 200


@pytest.mark.parametrize(
    "password, reason",
    [
        ("Ab-42", "at least 8 characters"),
        ("quizarena2026", "too common"),
        ("onlyletters-here", "letter and one digit"),
        ("Gestion-QuizArena-9", "name or email"),
    ],
)
def test_refuses_weak_passwords(session_factory, password, reason):
    with session_factory() as db, pytest.raises(AdminCreationError, match=reason):
        create_admin(db, "gestion@quizarena.app", "Gestion QuizArena", password)


def test_refuses_an_existing_email(client, session_factory):
    register(client, "taken@quizarena.app")
    with session_factory() as db, pytest.raises(AdminCreationError, match="already exists"):
        create_admin(db, "taken@quizarena.app", "Someone Else", STRONG)
