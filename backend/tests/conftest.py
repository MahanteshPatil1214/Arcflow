"""Shared fixtures: a migrated test database and a client wired to it."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.core.config import settings
from app.core.database import Base, get_db
from app.main import app

BACKEND_DIR = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="session")
def database_url(tmp_path_factory: pytest.TempPathFactory) -> str:
    """Where tests run: TEST_DATABASE_URL (CI's Postgres service) when set,
    otherwise a throwaway SQLite file. Migrations are applied once."""
    url = settings.test_database_url
    if url is None:
        directory = tmp_path_factory.mktemp("database")
        url = f"sqlite+pysqlite:///{directory / 'arcflow_test.db'}"

    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "head")
    return url


@pytest.fixture(scope="session")
def engine(database_url: str) -> Iterator[Engine]:
    # SQLite is file-backed and shared across test threads by TestClient.
    connect_args = {"check_same_thread": False} if url_is_sqlite(database_url) else {}
    engine = create_engine(database_url, connect_args=connect_args)
    yield engine
    engine.dispose()


def url_is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


@pytest.fixture()
def session(engine: Engine) -> Iterator[Session]:
    """A session on the test database, starting from empty tables."""
    present = set(inspect(engine).get_table_names())
    with engine.begin() as connection:
        # reversed = children before parents, so FKs never block a delete.
        for table in reversed(Base.metadata.sorted_tables):
            if table.name in present:
                connection.execute(table.delete())

    test_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    try:
        yield test_session
    finally:
        test_session.close()


@pytest.fixture()
def client(session: Session) -> Iterator[TestClient]:
    """A client whose `get_db` dependency yields the test session."""

    def override_get_db() -> Iterator[Session]:
        yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
