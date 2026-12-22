"""Give the administrator role to an existing account (the app itself cannot create admins).

Usage (from backend/, with DATABASE_URL pointing at the right database):
    python -m scripts.make_admin someone@example.com
"""

import sys

from app.core.database import SessionLocal
from app.models import UserRole
from app.repositories import user_repo


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python -m scripts.make_admin <email>")
        return 2
    email = sys.argv[1].strip().lower()
    with SessionLocal() as db:
        user = user_repo.get_by_email(db, email)
        if user is None:
            print(f"No account with the email {email}. Sign up first, then run this again.")
            return 1
        if user.role is UserRole.ADMIN:
            print(f"{email} is already an administrator.")
            return 0
        user.role = UserRole.ADMIN
        db.commit()
    print(f"{email} is now an administrator.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
