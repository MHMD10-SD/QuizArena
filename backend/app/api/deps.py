"""FastAPI dependencies: database session, current user, role checks (RBAC)."""

from datetime import UTC, datetime
from typing import Annotated

import jwt
from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.models import User, UserRole
from app.repositories import user_repo

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token", auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]


def get_account(db: DbSession, token: Annotated[str | None, Depends(oauth2_scheme)]) -> User:
    """The logged-in user, even one who still has to replace a temporary password. Only for the
    few routes needed to do so (profile, password change, logout)."""
    if not token:
        raise UnauthorizedError("Authentification requise.", "not_authenticated")
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
        version = int(payload["ver"])
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Session expirée, reconnectez-vous.", "token_expired") from exc
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise UnauthorizedError("Jeton d'authentification invalide.", "invalid_token") from exc

    user = user_repo.get_by_id(db, user_id)
    if user is None:
        raise UnauthorizedError("Utilisateur introuvable.", "invalid_token")
    if version != user.token_version:
        raise UnauthorizedError("Session terminée, reconnectez-vous.", "token_revoked")
    return user


def client_ip(request: Request) -> str:
    """Address of the caller (behind Render's proxy, uvicorn --proxy-headers fills it in)."""
    return (request.client.host if request.client else None) or "unknown"


ClientIp = Annotated[str, Depends(client_ip)]


Account = Annotated[User, Depends(get_account)]


def session_start(_user: Account, token: Annotated[str | None, Depends(oauth2_scheme)]) -> datetime:
    """When the password was typed for this session (`_user`: the token is valid). Tokens issued
    before this claim existed fall back to their own creation time."""
    payload = decode_access_token(token)
    timestamp = payload.get("auth_time", payload.get("iat", 0))
    return datetime.fromtimestamp(timestamp, UTC)


SessionStart = Annotated[datetime, Depends(session_start)]


def get_current_user(user: Account) -> User:
    if user.must_change_password:
        raise ForbiddenError(
            "Choisissez d'abord un nouveau mot de passe.", "password_change_required"
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_teacher(user: CurrentUser) -> User:
    if user.role is not UserRole.TEACHER:
        raise ForbiddenError("Action réservée aux enseignants.", "teacher_only")
    return user


def require_student(user: CurrentUser) -> User:
    if user.role is not UserRole.STUDENT:
        raise ForbiddenError("Action réservée aux étudiants.", "student_only")
    return user


def require_admin(user: CurrentUser) -> User:
    if user.role is not UserRole.ADMIN:
        raise ForbiddenError("Action réservée aux administrateurs.", "admin_only")
    return user


def require_participant(user: CurrentUser) -> User:
    if user.role not in (UserRole.STUDENT, UserRole.TEACHER):
        raise ForbiddenError(
            "La messagerie est réservée aux étudiants et aux enseignants.", "messages_not_for_admin"
        )
    return user


Participant = Annotated[User, Depends(require_participant)]
Teacher = Annotated[User, Depends(require_teacher)]
Admin = Annotated[User, Depends(require_admin)]
Student = Annotated[User, Depends(require_student)]
