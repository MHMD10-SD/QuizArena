"""Start-up cost matters: Render's free plan restarts the API (0.1 CPU) after inactivity."""

import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect

BACKEND_DIR = Path(__file__).resolve().parents[2]


def run_python(code: str, database_url: str) -> subprocess.CompletedProcess:
    env = {
        **os.environ,
        "DATABASE_URL": database_url,
        "JWT_SECRET_KEY": "startup-test-secret-0123456789abcdefgh",
    }
    return subprocess.run(  # noqa: S603 - fixed test code run with this interpreter
        [sys.executable, "-c", code],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )


def test_importing_the_app_does_not_load_the_anthropic_sdk():
    # The SDK alone took ~2.5 s to import; it is loaded only when the AI tutor is used.
    result = run_python("import sys, app.main; print('anthropic' in sys.modules)", "sqlite://")
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "False"


def test_serve_migrate_brings_an_empty_database_up_to_date(tmp_path):
    url = f"sqlite:///{(tmp_path / 'fresh.db').as_posix()}"
    result = run_python("from app.serve import migrate; migrate()", url)
    assert result.returncode == 0, result.stderr
    tables = set(inspect(create_engine(url)).get_table_names())
    assert {"users", "quizzes", "attempts", "auth_attempts", "alembic_version"} <= tables


def test_google_only_accounts_survive_a_downgrade(tmp_path):
    url = f"sqlite:///{(tmp_path / 'google.db').as_posix()}"
    code = """
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from app.core.database import engine

config = Config("alembic.ini")
command.upgrade(config, "head")
with engine.begin() as db:
    db.execute(text(
        "INSERT INTO users (email, full_name, role, google_sub, created_at) "
        "VALUES ('n@gmail.com', 'Nadia', 'student', 'g-1', '2026-12-22')"
    ))
command.downgrade(config, "0004")
with engine.begin() as db:
    print(db.execute(text("SELECT hashed_password FROM users")).scalar_one())
command.upgrade(config, "head")
"""
    result = run_python(code, url)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "!"  # not a bcrypt hash: no password can match it
