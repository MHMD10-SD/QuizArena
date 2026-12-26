"""Application settings, loaded from environment variables (or a local .env file).

No secret has a default value: JWT_SECRET_KEY must be provided by the environment.
"""

from functools import lru_cache

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(value: str) -> str:
    """Neon / Supabase / Render hand out "postgres://" or "postgresql://" URLs;
    SQLAlchemy needs the explicit psycopg (v3) driver."""
    if value.startswith("postgres://"):
        value = "postgresql://" + value[len("postgres://") :]
    if value.startswith("postgresql://"):
        value = "postgresql+psycopg://" + value[len("postgresql://") :]
    return value


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "QuizArena API"
    environment: str = "development"

    # Database: SQLite for quick local runs, PostgreSQL (Neon/Supabase) in production.
    database_url: str = "sqlite:///./quizarena.db"

    # Authentication
    jwt_secret_key: str = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = Field(default=60, ge=1, le=60 * 24 * 7)
    # Tokens are renewed while the app is used, up to this long after the password was typed.
    session_max_hours: int = Field(default=12, ge=1, le=24 * 7)

    # "Sign in with Google": the web client ID (public, not a secret). Empty = button and route off.
    google_client_id: str | None = None

    # Brute-force protection (counted in the database, so it survives restarts)
    login_max_failures_per_email: int = Field(default=5, ge=1, le=100)
    login_max_failures_per_ip: int = Field(default=20, ge=1, le=1000)
    login_window_seconds: int = Field(default=15 * 60, ge=10, le=24 * 3600)
    register_max_per_ip: int = Field(default=10, ge=1, le=1000)
    register_window_seconds: int = Field(default=3600, ge=10, le=24 * 3600)

    # Comma-separated list of allowed frontend origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"

    # Grace period added to the quiz duration to absorb network latency.
    network_margin_seconds: int = Field(default=10, ge=0, le=120)

    # Open Trivia DB integration
    opentdb_base_url: str = "https://opentdb.com/api.php"
    opentdb_timeout_seconds: float = Field(default=5.0, gt=0, le=30)

    # Import limits
    max_import_file_bytes: int = Field(default=1_000_000, ge=1_000)
    max_import_rows: int = Field(default=1000, ge=1)

    # AI tutor (Claude). Without an API key the chat is disabled and says so (503).
    anthropic_api_key: str | None = None
    llm_model: str = "claude-haiku-5-5"
    llm_effort: str = Field(default="low", pattern="^(low|medium|high|xhigh|max)$")
    llm_max_tokens: int = Field(default=16000, ge=256, le=64000)
    llm_timeout_seconds: float = Field(default=60.0, gt=0, le=600)
    chat_max_user_messages: int = Field(default=30, ge=1, le=500)  # per attempt: caps the cost
    help_max_messages: int = Field(default=10, ge=1, le=100)  # per attempt, during the quiz
    help_timeout_seconds: float = Field(default=20.0, gt=0, le=60)  # the clock is running
    chat_history_messages: int = Field(default=20, ge=2, le=200)  # sent back to the model

    @property
    def llm_enabled(self) -> bool:
        return bool(self.anthropic_api_key)

    @field_validator("database_url")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        return normalize_database_url(value)

    @model_validator(mode="after")
    def refuse_unsafe_production(self) -> "Settings":
        """Fail at start-up rather than run a production server with a dangerous setting."""
        if self.is_production:
            problems = []
            if self.is_sqlite:
                problems.append("DATABASE_URL must point to PostgreSQL, not SQLite")
            if any(o in ("*", "null") for o in self.cors_origin_list):
                problems.append("CORS_ORIGINS cannot contain '*' or 'null'")
            if any(
                o.startswith("http://") and "localhost" not in o and "127.0.0.1" not in o
                for o in self.cors_origin_list
            ):
                problems.append("CORS_ORIGINS must use https:// in production")
            if problems:
                raise ValueError("Unsafe production configuration: " + "; ".join(problems))
        return self

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()
        ]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
