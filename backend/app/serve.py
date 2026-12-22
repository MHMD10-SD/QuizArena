"""Production entry point: apply the migrations, then serve the API, in ONE Python process.

Running `alembic upgrade head && uvicorn ...` starts two interpreters that each import
SQLAlchemy and the models. On Render's free plan (0.1 CPU, restarted after every period of
inactivity) that duplicated start-up work is a noticeable part of the wake-up time.

    python -m app.serve

Environment: PORT (default 8000), FORWARDED_ALLOW_IPS (default 127.0.0.1: trust
X-Forwarded-For only from a real reverse proxy; '*' on Render, which is one).
"""

import os
from pathlib import Path

import uvicorn
from alembic.config import Config

from alembic import command

BACKEND_DIR = Path(__file__).resolve().parent.parent


def migrate() -> None:
    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")


def main() -> None:
    migrate()
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",  # noqa: S104 - inside a container / PaaS instance
        port=int(os.environ.get("PORT", "8000")),
        proxy_headers=True,
        forwarded_allow_ips=os.environ.get("FORWARDED_ALLOW_IPS", "127.0.0.1"),
    )


if __name__ == "__main__":
    main()
