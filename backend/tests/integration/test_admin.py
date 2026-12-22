"""Sign-up creates students only; administrators grant or remove the teacher role."""

import pytest

from tests.conftest import PASSWORD, register


@pytest.fixture
def admin(client) -> dict:
    return register(client, "admin@example.com", "admin", "Admin")


def user_id(client, headers) -> int:
    return client.get("/api/auth/me", headers=headers).json()["id"]


def test_sign_up_always_creates_a_student(client):
    response = client.post(
        "/api/auth/register",
        json={"email": "new@example.com", "full_name": "New User", "password": PASSWORD},
    )
    assert response.status_code == 201 and response.json()["user"]["role"] == "student"


@pytest.mark.parametrize("role", ["teacher", "admin", "student"])
def test_sign_up_refuses_to_choose_a_role(client, role):
    response = client.post(
        "/api/auth/register",
        json={"email": "x@example.com", "full_name": "X Y", "password": PASSWORD, "role": role},
    )
    assert response.status_code == 422


def test_admin_promotes_a_student_who_becomes_teacher_immediately(client, admin):
    student = register(client, "future.teacher@example.com", name="Future Teacher")
    assert (
        client.post(
            "/api/quizzes", headers=student, json={"title": "Mon quiz", "duration_seconds": 60}
        ).status_code
        == 403
    )

    response = client.patch(
        f"/api/admin/users/{user_id(client, student)}/role", headers=admin, json={"role": "teacher"}
    )
    assert response.status_code == 200, response.text
    assert response.json()["role"] == "teacher"

    # Same token as before: the role is read from the database on every request.
    created = client.post(
        "/api/quizzes", headers=student, json={"title": "Mon quiz", "duration_seconds": 60}
    )
    assert created.status_code == 201
    listed = client.get("/api/admin/users?role=teacher", headers=admin).json()
    assert [(u["email"], u["quiz_count"]) for u in listed["users"]] == [
        ("future.teacher@example.com", 1)
    ]

    # ...and back to student: teacher routes are closed again.
    client.patch(
        f"/api/admin/users/{user_id(client, student)}/role", headers=admin, json={"role": "student"}
    )
    assert client.get("/api/quizzes", headers=student).status_code == 200
    assert (
        client.post(
            "/api/quizzes", headers=student, json={"title": "Encore", "duration_seconds": 60}
        ).status_code
        == 403
    )


def test_user_list_search_and_counts(client, admin, teacher, student):
    data = client.get("/api/admin/users", headers=admin).json()
    assert data["counts"] == {"student": 1, "teacher": 1, "admin": 1}
    assert {u["email"] for u in data["users"]} == {
        "admin@example.com",
        "prof@example.com",
        "alice@example.com",
    }
    found = client.get("/api/admin/users?search=ALIC", headers=admin).json()["users"]
    assert [u["email"] for u in found] == ["alice@example.com"]
    # "%" and "_" are matched literally, not as SQL wildcards
    assert client.get("/api/admin/users?search=%25", headers=admin).json()["users"] == []


def test_role_change_rules(client, admin):
    me = user_id(client, admin)
    own = client.patch(f"/api/admin/users/{me}/role", headers=admin, json={"role": "teacher"})
    assert own.status_code == 409 and own.json()["code"] == "cannot_change_own_role"

    other_admin = register(client, "admin2@example.com", "admin")
    locked = client.patch(
        f"/api/admin/users/{user_id(client, other_admin)}/role",
        headers=admin,
        json={"role": "student"},
    )
    assert locked.status_code == 403 and locked.json()["code"] == "cannot_change_admin"

    student = register(client, "s@example.com")
    to_admin = client.patch(
        f"/api/admin/users/{user_id(client, student)}/role", headers=admin, json={"role": "admin"}
    )
    assert to_admin.status_code == 422  # only student/teacher can be set from the app

    missing = client.patch("/api/admin/users/999999/role", headers=admin, json={"role": "teacher"})
    assert missing.status_code == 404 and missing.json()["code"] == "user_not_found"


def test_only_admins_reach_admin_routes(client, teacher, student):
    for headers in (teacher, student):
        assert client.get("/api/admin/users", headers=headers).status_code == 403
        assert (
            client.patch(
                "/api/admin/users/1/role", headers=headers, json={"role": "teacher"}
            ).json()["code"]
            == "admin_only"
        )
    assert client.get("/api/admin/users").status_code == 401
