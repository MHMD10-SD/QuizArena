from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import ClientIp, CurrentUser, DbSession
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentification"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: DbSession, ip: ClientIp) -> TokenResponse:
    """Create a STUDENT account and return a JWT (rate-limited per network address)."""
    user = auth_service.register(db, data, ip)
    return auth_service.issue_token(user)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: DbSession, ip: ClientIp) -> TokenResponse:
    """429 `too_many_attempts` after repeated failures (Retry-After header)."""
    user = auth_service.authenticate(db, data.email, data.password, ip)
    return auth_service.issue_token(user)


@router.post("/token", response_model=TokenResponse, include_in_schema=True)
def token(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession, ip: ClientIp
) -> TokenResponse:
    """OAuth2 form login, used by the "Authorize" button of /docs (username = email)."""
    user = auth_service.authenticate(db, form.username.strip().lower(), form.password, ip)
    return auth_service.issue_token(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(user: CurrentUser, db: DbSession):
    """Revoke every token of the current user (all devices)."""
    auth_service.logout(db, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
