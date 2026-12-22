from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError

from app.core.security import BCRYPT_MAX_BYTES
from app.domain.passwords import contains_personal_info, is_common_password
from app.models.enums import UserRole


def check_password_policy(value: str) -> str:
    """Sign-up password rules, shared by sign-up, password change and create_admin.
    PydanticCustomError types are translated by the frontend (pydantic.<type>)."""
    if len(value.encode("utf-8")) > BCRYPT_MAX_BYTES:
        raise PydanticCustomError(
            "password_too_long",
            "Password must be at most {max} bytes",
            {"max": BCRYPT_MAX_BYTES},
        )
    if not any(ch.isalpha() for ch in value) or not any(ch.isdigit() for ch in value):
        raise PydanticCustomError(
            "password_too_weak", "Password must contain at least one letter and one digit"
        )
    if is_common_password(value):
        raise PydanticCustomError(
            "password_too_common", "This password is too common: choose another one"
        )
    return value


class RegisterRequest(BaseModel):
    """Self sign-up. Every new account is a STUDENT: there is deliberately no role field
    (extra="forbid" rejects one), only an administrator can grant the teacher role."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("email")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.lower()

    @field_validator("password")
    @classmethod
    def password_rules(cls, value: str) -> str:
        return check_password_policy(value)

    @model_validator(mode="after")
    def password_not_personal(self):
        if contains_personal_info(self.password, self.email, self.full_name):
            raise PydanticCustomError(
                "password_contains_personal_info",
                "The password must not contain your name or email",
            )
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.lower()


class GoogleSignIn(BaseModel):
    """`credential`: ID token signed by Google. `nonce`: random value whose SHA-256 (base64url) was
    sent to Google. `password`: only to connect Google to an account that already uses the email."""

    model_config = ConfigDict(extra="forbid")

    credential: str = Field(
        max_length=4096, pattern=r"^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$"
    )  # a signed JWT
    nonce: str = Field(min_length=32, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")
    password: str | None = Field(default=None, min_length=1, max_length=128)


class ProfileUpdate(BaseModel):
    """What a user may change on their own profile. Email and role are not editable here."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    full_name: str = Field(min_length=2, max_length=120)


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("new_password")
    @classmethod
    def new_password_rules(cls, value: str) -> str:
        return check_password_policy(value)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: UserRole
    created_at: datetime
    must_change_password: bool
    has_password: bool
    google_linked: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"  # noqa: S105 - OAuth2 token type, not a password
    expires_in: int
    user: UserOut
