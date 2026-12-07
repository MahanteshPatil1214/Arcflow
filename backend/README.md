# Arcflow backend

FastAPI service for Arcflow.

## Commands

Run these from `backend/`:

| Command                                | Description                     |
| -------------------------------------- | ------------------------------- |
| `pip install -e ".[dev]"`              | Install app + dev tools         |
| `uvicorn app.main:app --reload`        | Dev server at `:8000` (`/health`) |
| `alembic upgrade head`                 | Apply database migrations       |
| `alembic revision --autogenerate -m x` | Create a migration from models  |
| `pytest`                               | Run tests                       |
| `ruff check .`                         | Lint                            |
| `ruff format .`                        | Format                          |

## Database

SQLAlchemy + Alembic against PostgreSQL (via psycopg 3).

- Connection settings come from the environment (`.env` in the repo root is
  read automatically): `DATABASE_URL`, or the `POSTGRES_USER`,
  `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` and `POSTGRES_DB`
  variables it is composed from.
- Migrations live in `alembic/versions/`; `docker compose up` applies them
  on backend startup (see the `Dockerfile` CMD), or run
  `alembic upgrade head` manually.
- Tests run migrations against SQLite by default and additionally against a
  real PostgreSQL when `TEST_DATABASE_URL` is set (CI provides a Postgres
  service for this).

See [`../docs/PLAN.md`](../docs/PLAN.md) for the implementation plan.
