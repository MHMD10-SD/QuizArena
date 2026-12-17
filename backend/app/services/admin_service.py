"""Account administration: administrators grant or remove the teacher role."""

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.models import User, UserRole
from app.repositories import user_repo
from app.schemas.admin import AdminUserList, AdminUserOut, RoleChangeIn, RoleCounts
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


def _to_out(user: User, quizzes: dict[int, int], attempts: dict[int, int]) -> AdminUserOut:
    return AdminUserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        created_at=user.created_at,
        quiz_count=quizzes.get(user.id, 0),
        attempt_count=attempts.get(user.id, 0),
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
