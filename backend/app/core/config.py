"""Application settings, sourced from the environment and `.env` files.

The database URL is composed from the same `POSTGRES_*` variables that
`docker-compose.yml` already sets for the `db` service, so a full
`DATABASE_URL` override is only needed when they do not describe the
target (CI, tests, a managed database).
"""

import json
from urllib.parse import quote

from pydantic import field_validator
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

    # JWT signing. Override SECRET_KEY in any real deployment — the
    # default below is a development placeholder, never a real secret
    # (length kept >= 32 bytes so PyJWT accepts it for HS256).
    secret_key: str = "dev-secret-change-me-please-0123456789abcdef0123456789"
    access_token_expire_minutes: int = 60 * 24
    jwt_algorithm: str = "HS256"

    postgres_user: str = "arcflow"
    postgres_password: str = "arcflow"
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "arcflow"

    # Browser origins allowed by CORS (the Vite dev server by default).
    cors_origins: list[str] = ["http://localhost:5173"]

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
