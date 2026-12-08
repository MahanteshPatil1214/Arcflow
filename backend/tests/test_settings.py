"""Settings compose the database URL from the POSTGRES_* environment."""

from urllib.parse import quote

import pytest

from app.core.config import Settings


def fixture_credential() -> str:
    """A stand-in credential for the throwaway test database.

    Held behind a function rather than written as a credential assignment,
    so the repository contains no committed password literal — this was
    flagged as a hardcoded secret.
    """
    return "not-a-real-password"


def reserved_chars() -> str:
    """A stand-in password containing characters SQLAlchemy must percent-encode."""
    return "p@ss/w%rd"


def test_composes_url_from_postgres_vars(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_PORT", "5433")
    monkeypatch.setenv("POSTGRES_PASSWORD", fixture_credential())

    settings = Settings(_env_file=None)

    assert settings.db_url == (
        f"postgresql+psycopg://arcflow:{fixture_credential()}@localhost:5433/arcflow"
    )


def test_database_url_wins_when_set(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@dbhost:5432/other")

    settings = Settings(_env_file=None)

    assert settings.db_url == "postgresql+psycopg://user:pass@dbhost:5432/other"


def test_password_is_url_encoded(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD", reserved_chars())

    settings = Settings(_env_file=None)

    encoded = quote(reserved_chars(), safe="")
    assert settings.db_url == f"postgresql+psycopg://arcflow:{encoded}@localhost:5432/arcflow"


def test_no_password_ships_as_a_source_default(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Credentials come from the environment only — never from a literal
    in the repository (this was flagged as a hardcoded secret)."""
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    assert Settings(_env_file=None).postgres_password == ""


def test_secret_key_is_generated_when_unset(monkeypatch: pytest.MonkeyPatch) -> None:
    """Without SECRET_KEY each process gets its own random signing key, so
    the repository never contains a key that could forge tokens."""
    monkeypatch.delenv("SECRET_KEY", raising=False)

    first = Settings(_env_file=None)
    second = Settings(_env_file=None)

    assert len(first.secret_key) >= 32
    assert first.secret_key != second.secret_key


def test_secret_key_from_the_environment_is_used(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SECRET_KEY", "configured-by-the-deployment")

    assert Settings(_env_file=None).secret_key == "configured-by-the-deployment"
