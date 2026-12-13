"""Application settings, sourced from the environment and `.env` files.

The database URL is composed from the same `POSTGRES_*` variables that
`docker-compose.yml` already sets for the `db` service, so a full
`DATABASE_URL` override is only needed when they do not describe the
target (CI, tests, a managed database).
"""

import json
import secrets
from urllib.parse import quote

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Repo-root `.env` is used when the app runs from `backend/` (dev) or
    # from the repository root; `extra="ignore"` keeps unrelated variables
    # (ports, frontend settings) from breaking startup.
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Full SQLAlchemy URL; wins over the composed POSTGRES_* fallback.
    database_url: str | None = None
    # Databases used by the test suite (set in CI, see ci.yml).
    test_database_url: str | None = None

    # JWT signing. Set SECRET_KEY in any real deployment. When it is unset
    # (local dev, CI) a random key is generated for the process, so no
    # signing key — not even a placeholder — is ever committed; dev sessions
    # simply end when the process restarts.
    secret_key: str = Field(default_factory=lambda: secrets.token_hex(32))
    access_token_expire_minutes: int = 60 * 24
    jwt_algorithm: str = "HS256"

    # Credentials live in the environment only (`.env`, see .env.example),
    # never in source: compose requires POSTGRES_PASSWORD there, or set the
    # full DATABASE_URL instead.
    postgres_user: str = "arcflow"
    postgres_password: str = ""
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "arcflow"

    # Browser origins allowed by CORS (the Vite dev server by default).
    cors_origins: list[str] = ["http://localhost:5173"]

    # Anthropic API for AI diagram generation (Phase 6). The key lives only
    # in the environment (`.env`, see .env.example) and is never committed;
    # when it is unset the AI features answer "not configured" instead of
    # failing at import time.
    anthropic_api_key: str | None = None
    anthropic_model: str = "claude-sonnet-5-5"

    # AI generation limits per user (Phase 6.4): a sliding minute window
    # for bursts plus a UTC-day quota, counted in the `ai_usage` table.
    ai_rate_limit: int = 10
    ai_daily_quota: int = 100

    # Collaboration sockets (Phase 7.1): how often the server pings each
    # connection so idle proxies and dead peers drop cleanly.
    ws_heartbeat_seconds: float = 30.0

    # Public origin of the frontend editor; share links (Phase 7.4) point
    # recipients here with `?share=<token>`.
    frontend_url: str = "http://localhost:5174"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_origins(cls, value: object) -> object:
        # Accept `a,b` (plain .env line), a JSON array, or an already-parsed list.
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)
            return [part.strip() for part in text.split(",") if part.strip()]
        return value

    @property
    def db_url(self) -> str:
        """The SQLAlchemy URL for the primary database."""
        if self.database_url:
            return self.database_url
        password = quote(self.postgres_password, safe="")
        return (
            f"postgresql+psycopg://{self.postgres_user}:{password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )


settings = Settings()
