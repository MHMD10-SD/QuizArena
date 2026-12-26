from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import Account, ClientIp, CurrentUser, DbSession, SessionStart
from app.schemas.auth import (
    GoogleSignIn,
    LoginRequest,
    PasswordChange,
    ProfileUpdate,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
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


@router.post("/google", response_model=TokenResponse)
def google(data: GoogleSignIn, db: DbSession, ip: ClientIp) -> TokenResponse:
    """Sign in with Google; the first time, creates a STUDENT account. 409 `google_link_required`
    when a password account already uses this email: send its password once to connect them."""
    user = auth_service.sign_in_with_google(db, data, ip)
    return auth_service.issue_token(user)


@router.post("/token", response_model=TokenResponse, include_in_schema=True)
def token(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession, ip: ClientIp
) -> TokenResponse:
    """OAuth2 form login, used by the "Authorize" button of /docs (username = email)."""
    user = auth_service.authenticate(db, form.username.strip().lower(), form.password, ip)
    return auth_service.issue_token(user)


@router.post("/refresh", response_model=TokenResponse)
def refresh(user: Account, started_at: SessionStart, db: DbSession) -> TokenResponse:
    """New token for a session in use, without the password. 403 `session_limit_reached` once the
    session is too old (12 h by default), except while the student is taking a quiz."""
    return auth_service.renew_session(db, user, started_at)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(user: Account, db: DbSession):
    """Revoke every token of the current user (all devices)."""
    auth_service.logout(db, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserOut)
def me(user: Account) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
def update_me(data: ProfileUpdate, user: CurrentUser, db: DbSession) -> UserOut:
    """Change the display name (email and role cannot be changed here)."""
    return UserOut.model_validate(auth_service.update_profile(db, user, data))


@router.post("/me/password", response_model=TokenResponse)
def change_password(
    data: PasswordChange, user: Account, db: DbSession, ip: ClientIp
) -> TokenResponse:
    """400 `invalid_current_password` / `password_unchanged`; 429 after repeated wrong
    current passwords. Signs out every other session and returns a new token for this one."""
    user = auth_service.change_password(db, user, data, ip)
    return auth_service.issue_token(user)
