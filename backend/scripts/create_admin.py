"""Create a dedicated administrator account (the app itself cannot create admins).

The password is typed in a hidden prompt (twice) and never shown, stored in clear or
passed on the command line. It must follow the sign-up policy: at least 8 characters,
a letter and a digit, not a common password, not containing the name or email.

Usage (from backend/, with DATABASE_URL pointing at the right database):
    python -m scripts.create_admin admin@example.com "Admin Name"
"""

import getpass
import sys

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import User, UserRole
from app.repositories import user_repo
from app.schemas.auth import RegisterRequest


class AdminCreationError(ValueError):
    """The account cannot be created; the message says why."""


def create_admin(db: Session, email: str, full_name: str, password: str) -> User:
    """Validate with the sign-up rules and create the admin."""
    try:
        data = RegisterRequest(email=email, full_name=full_name, password=password)
    except ValidationError as exc:
        reasons = "; ".join(error["msg"] for error in exc.errors())
        raise AdminCreationError(reasons) from None
    if user_repo.get_by_email(db, data.email) is not None:
        raise AdminCreationError(
            f"An account with {data.email} already exists (use scripts.make_admin to promote it)"
        )
    user = User(
        email=data.email,
        full_name=data.full_name,
        hashed_password=hash_password(data.password),
        role=UserRole.ADMIN,
    )
    user_repo.add(db, user)
    db.commit()
    return user


def main() -> int:
    if len(sys.argv) != 3:
        print('Usage: python -m scripts.create_admin <email> "<full name>"')
        return 2
    email, full_name = sys.argv[1], sys.argv[2]
    password = getpass.getpass("New admin password (hidden): ")
    if getpass.getpass("Repeat the password: ") != password:
        print("The two passwords differ: nothing was created.")
        return 1
    with SessionLocal() as db:
        try:
            user = create_admin(db, email, full_name, password)
        except AdminCreationError as exc:
            print(f"Not created: {exc}")
            return 1
    print(f"Administrator created: {user.email} ({user.full_name}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
