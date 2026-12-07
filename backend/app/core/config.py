"""Application settings, sourced from the environment and `.env` files.

The database URL is composed from the same `POSTGRES_*` variables that
`docker-compose.yml` already sets for the `db` service, so a full
`DATABASE_URL` override is only needed when they do not describe the
target (CI, tests, a managed database).
"""

from urllib.parse import quote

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

    postgres_user: str = "arcflow"
    postgres_password: str = "arcflow"
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "arcflow"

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
