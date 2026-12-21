"""Account administration: teacher role, and password reset for users who forgot theirs."""

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.core.security import hash_password
from app.domain.passwords import generate_temporary_password
from app.models import User, UserRole
from app.models.security import LOGIN
from app.repositories import security_repo, user_repo
from app.schemas.admin import (
    AdminUserList,
    AdminUserOut,
    PasswordResetOut,
    RoleChangeIn,
    RoleCounts,
)
from app.services import audit_service


def check_role_change(actor: User, target: User, new_role: UserRole) -> None:
    """Business rules of a role change (raise on refusal).

    - an administrator cannot change their own role (no accidental lock-out);
    - administrator accounts cannot be changed from the app (only with the CLI script);
    - only student <-> teacher is possible here (the schema already restricts it).
    """
    if new_role is UserRole.ADMIN:
        raise ForbiddenError(
            "Le rôle administrateur ne s'attribue pas depuis l'application.",
            "cannot_grant_admin",
        )
    if target.id == actor.id:
        raise ConflictError(
            "Vous ne pouvez pas modifier votre propre rôle.", "cannot_change_own_role"
        )
    if target.role is UserRole.ADMIN:
        raise ForbiddenError(
            "Le rôle d'un administrateur ne peut pas être modifié depuis l'application.",
            "cannot_change_admin",
        )


def check_password_reset(actor: User, target: User) -> None:
    """An administrator resets students and teachers only: their own password is changed from the
    profile (current password required), and one administrator cannot take over another's
    account."""
    if target.id == actor.id:
        raise ConflictError(
            "Changez votre propre mot de passe depuis votre profil.", "cannot_reset_own_password"
        )
    if target.role is UserRole.ADMIN:
        raise ForbiddenError(
            "Le mot de passe d'un administrateur ne peut pas être réinitialisé ici.",
            "cannot_reset_admin_password",
        )


def _to_out(user: User, quizzes: dict[int, int], attempts: dict[int, int]) -> AdminUserOut:
    return AdminUserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        created_at=user.created_at,
        quiz_count=quizzes.get(user.id, 0),
        attempt_count=attempts.get(user.id, 0),
        must_change_password=user.must_change_password,
    )


def list_users(db: Session, *, text: str | None, role: UserRole | None) -> AdminUserList:
    users = user_repo.search(db, text=(text or "").strip() or None, role=role)
    ids = [user.id for user in users]
    quizzes, attempts = user_repo.quiz_counts(db, ids), user_repo.attempt_counts(db, ids)
    counts = user_repo.role_counts(db)
    return AdminUserList(
        users=[_to_out(user, quizzes, attempts) for user in users],
        counts=RoleCounts(
            student=counts[UserRole.STUDENT],
            teacher=counts[UserRole.TEACHER],
            admin=counts[UserRole.ADMIN],
        ),
    )


def change_role(
    db: Session, admin: User, user_id: int, payload: RoleChangeIn, ip: str | None = None
) -> AdminUserOut:
    target = user_repo.get_by_id(db, user_id)
    if target is None:
        raise NotFoundError("Utilisateur introuvable.", "user_not_found")
    new_role = UserRole(payload.role)
    check_role_change(admin, target, new_role)
    previous = target.role
    target.role = new_role  # takes effect on the user's very next request (role read from DB)
    if previous is not new_role:
        audit_service.record(
            db,
            admin,
            audit_service.ROLE_CHANGED,
            target=target,
            details={"from": previous.value, "to": new_role.value},
            ip=ip,
        )
    db.commit()
    return _to_out(
        target,
        user_repo.quiz_counts(db, [target.id]),
        user_repo.attempt_counts(db, [target.id]),
    )


def reset_password(
    db: Session, admin: User, user_id: int, ip: str | None = None
) -> PasswordResetOut:
    """Replace a forgotten password with a temporary one, returned once to the administrator.

    Every session of the user is closed, a login lockout is lifted (people who forgot their
    password have usually just locked themselves out), and the user must choose a new password
    before doing anything else.
    """
    target = user_repo.get_by_id(db, user_id)
    if target is None:
        raise NotFoundError("Utilisateur introuvable.", "user_not_found")
    check_password_reset(admin, target)
    temporary = generate_temporary_password()
    target.hashed_password = hash_password(temporary)
    target.must_change_password = True
    target.token_version += 1
    security_repo.clear_failures(db, LOGIN, target.email)
    audit_service.record(db, admin, audit_service.PASSWORD_RESET, target=target, ip=ip)
    db.commit()
    return PasswordResetOut(
        user=_to_out(
            target,
            user_repo.quiz_counts(db, [target.id]),
            user_repo.attempt_counts(db, [target.id]),
        ),
        temporary_password=temporary,
    )
