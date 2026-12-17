"""FastAPI dependencies: database session, current user, role checks (RBAC)."""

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


def get_current_user(db: DbSession, token: Annotated[str | None, Depends(oauth2_scheme)]) -> User:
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


Teacher = Annotated[User, Depends(require_teacher)]
Admin = Annotated[User, Depends(require_admin)]
Student = Annotated[User, Depends(require_student)]
