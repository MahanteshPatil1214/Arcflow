"""Settings compose the database URL from the POSTGRES_* environment."""

from urllib.parse import quote

import pytest

from app.core.config import Settings


def test_composes_url_from_postgres_vars(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_PORT", "5433")

    settings = Settings(_env_file=None)

    assert settings.db_url == "postgresql+psycopg://arcflow:arcflow@localhost:5433/arcflow"


def test_database_url_wins_when_set(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@dbhost:5432/other")

    settings = Settings(_env_file=None)

    assert settings.db_url == "postgresql+psycopg://user:pass@dbhost:5432/other"


def test_password_is_url_encoded(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD", "p@ss/w%rd")

    settings = Settings(_env_file=None)

    encoded = quote("p@ss/w%rd", safe="")
    assert settings.db_url == f"postgresql+psycopg://arcflow:{encoded}@localhost:5432/arcflow"
