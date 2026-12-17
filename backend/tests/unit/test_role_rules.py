from types import SimpleNamespace

import pytest

from app.core.exceptions import ConflictError, ForbiddenError
from app.models.enums import UserRole
from app.services.admin_service import check_role_change

ADMIN = SimpleNamespace(id=1, role=UserRole.ADMIN)


def user(user_id, role):
    return SimpleNamespace(id=user_id, role=role)


@pytest.mark.parametrize(
    ("target", "new_role"),
    [
        (user(2, UserRole.STUDENT), UserRole.TEACHER),
        (user(3, UserRole.TEACHER), UserRole.STUDENT),
        (user(4, UserRole.STUDENT), UserRole.STUDENT),  # no-op is allowed
    ],
)
def test_allowed_role_changes(target, new_role):
    check_role_change(ADMIN, target, new_role)


@pytest.mark.parametrize(
    ("target", "new_role", "error", "code"),
    [
        (ADMIN, UserRole.TEACHER, ConflictError, "cannot_change_own_role"),
        (user(5, UserRole.ADMIN), UserRole.STUDENT, ForbiddenError, "cannot_change_admin"),
        (user(6, UserRole.STUDENT), UserRole.ADMIN, ForbiddenError, "cannot_grant_admin"),
    ],
)
def test_refused_role_changes(target, new_role, error, code):
    with pytest.raises(error) as raised:
        check_role_change(ADMIN, target, new_role)
    assert raised.value.code == code
