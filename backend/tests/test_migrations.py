"""The migration chain runs: SQLite everywhere, Postgres when configured."""

import sqlite3
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine

from alembic import command
from app.core.config import settings

BACKEND_DIR = Path(__file__).resolve().parents[1]


def alembic_config(url: str) -> Config:
    """An alembic config pointed at `url` (tests always inject one)."""
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", url)
    return config


def head_revision(config: Config) -> str:
    """The latest revision id in the chain (it grows with every subtask)."""
    return ScriptDirectory.from_config(config).get_current_head()


def table_names(database: Path) -> set[str]:
    with sqlite3.connect(database) as connection:
        rows = connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
        return {row[0] for row in rows}


def test_first_migration_runs(tmp_path: Path) -> None:
    """`alembic upgrade head` succeeds and stamps the baseline revision."""
    database = tmp_path / "arcflow_test.db"
    config = alembic_config(f"sqlite+pysqlite:///{database}")

    command.upgrade(config, "head")

    assert "alembic_version" in table_names(database)
    with sqlite3.connect(database) as connection:
        versions = connection.execute("SELECT version_num FROM alembic_version").fetchall()
    assert versions == [(head_revision(config),)]

    # Downgrading back to base works and leaves no schema behind.
    command.downgrade(config, "base")
    with sqlite3.connect(database) as connection:
        remaining = (
            connection.execute("SELECT version_num FROM alembic_version").fetchall()
            if "alembic_version" in table_names(database)
            else []
        )
    assert remaining == []
    assert table_names(database) <= {"alembic_version"}


def test_migration_generates_sql_offline() -> None:
    """`alembic upgrade head --sql` emits statements without a database."""
    config = alembic_config("postgresql+psycopg://unused@localhost/unused")

    # The baseline is a no-op, so the output only carries the bookkeeping
    # needed to stamp a fresh database.
    buffer = StringIO()
    with redirect_stdout(buffer):
        command.upgrade(config, "head", sql=True)
    assert "alembic_version" in buffer.getvalue()


@pytest.mark.skipif(
    settings.test_database_url is None,
    reason="TEST_DATABASE_URL is not configured (CI sets it to a Postgres service)",
)
def test_first_migration_runs_on_postgres() -> None:
    """The same migration runs against a real PostgreSQL connection."""
    url = settings.test_database_url
    assert url is not None
    config = alembic_config(url)

    command.upgrade(config, "head")

    engine = create_engine(url)
    try:
        with engine.connect() as connection:
            version = connection.exec_driver_sql("SELECT version_num FROM alembic_version").scalar()
        assert version == head_revision(config)
    finally:
        engine.dispose()

    # Downgrading to base works on PostgreSQL too...
    command.downgrade(config, "base")

    # ...but the shared test database must be left migrated: this test runs
    # in the middle of the session, and later tests hit the same tables.
    command.upgrade(config, "head")
