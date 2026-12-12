# Arcflow backend

FastAPI service for Arcflow.

## Commands

Run these from `backend/`:

| Command                                | Description                       |
| -------------------------------------- | --------------------------------- |
| `pip install -e ".[dev]"`              | Install app + dev tools           |
| `uvicorn app.main:app --reload`        | Dev server at `:8000` (`/health`) |
| `alembic upgrade head`                 | Apply database migrations         |
| `alembic revision --autogenerate -m x` | Create a migration from models    |
| `pytest`                               | Run tests                         |
| `ruff check .`                         | Lint                              |
| `ruff format .`                        | Format                            |

## API

| Endpoint                                     | Description                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `GET /health`                                | Liveness probe                                                                       |
| `GET /libraries/symbols`                     | The symbol catalog: `{ sets: [{ category, symbols: [...] }] }` (public)              |
| `POST /auth/register`                        | Create an account (`email`, `password` ≥ 8 chars, optional `full_name`) → 201        |
| `POST /auth/login`                           | Exchange credentials for a bearer token (`401` on bad credentials)                   |
| `GET /auth/me`                               | The authenticated user (`Authorization: Bearer <token>`)                             |
| `POST /projects`                             | Create a project (`name`) → 201 with an empty scene                                  |
| `GET /projects`                              | The current user's projects, most recently updated first (no scenes)                 |
| `GET /projects/{id}`                         | One project including its `scene` (owner only, otherwise 404)                        |
| `PATCH /projects/{id}`                       | Update `name`, `scene` and/or `thumbnail` (owner only) — drives autosave             |
| `DELETE /projects/{id}`                      | Delete a project (owner only) → 204                                                  |
| `POST /projects/{id}/duplicate`              | Copy a project (scene + thumbnail) → 201                                             |
| `GET /projects/{id}/versions`                | Version history, newest first (headers only, no scenes)                              |
| `POST /projects/{id}/versions`               | Snapshot the current scene → 201                                                     |
| `POST /projects/{id}/versions/{vid}/restore` | Load a snapshot back → 200 with the restored scene                                   |
| `POST /diagrams/parse`                       | Parse DSL source → positioned elements, or 422 with `errors` (spec §9)               |
| `POST /diagrams/generate`                    | LLM turns a `prompt` into DSL source, validated via the parser (502/503 on failure)  |
| `WS /ws/projects/{id}`                       | Collaboration socket: welcome + heartbeat, JWT via `?token=`, owner only (4401/4404); binary frames sync the shared Yjs scene |

Scene PATCHes auto-checkpoint the state they overwrite at most once every
`VERSION_INTERVAL_MINUTES` (5); a restore snapshots the replaced state first,
so it can be undone.

Password hashing is bcrypt; tokens are JWTs (HS256) signed with `SECRET_KEY`
(see `.env.example` — required in any real deployment; when unset the backend
generates a random per-process key, so no signing key is ever committed).

CORS: browser origins are listed in `CORS_ORIGINS` (comma-separated or a JSON
array; defaults to the Vite dev server, `http://localhost:5173`).

AI generation (`POST /diagrams/generate`) needs `ANTHROPIC_API_KEY` in the
environment (`.env.example` documents it); without a key the endpoint
answers 503 instead of failing at startup. `ANTHROPIC_MODEL` overrides the
default Claude model. Every request that reaches the model is counted in
the `ai_usage` table and bounded per user: `AI_RATE_LIMIT` (default 10) per
sliding minute and `AI_DAILY_QUOTA` (default 100) per UTC day, with 429 +
`Retry-After` when either is exhausted.

The symbol catalog is `app/libraries/symbols.json`, exported from the
frontend's authored sets (`frontend/src/symbols`); a frontend test fails if
the two ever drift. Re-export with `EXPORT_SYMBOLS=1` in `frontend/` (see
`frontend/src/symbols/exportCatalog.test.ts`).

## Database

SQLAlchemy + Alembic against PostgreSQL (via psycopg 3).

- Connection settings come from the environment (`.env` in the repo root is
  read automatically): `DATABASE_URL`, or the `POSTGRES_USER`,
  `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` and `POSTGRES_DB`
  variables it is composed from. No credential is stored in the source
  tree — `POSTGRES_PASSWORD` must be set in `.env` (compose requires it).
- Migrations live in `alembic/versions/`; `docker compose up` applies them
  on backend startup (see the `Dockerfile` CMD), or run
  `alembic upgrade head` manually.
- Tests run migrations against SQLite by default and additionally against a
  real PostgreSQL when `TEST_DATABASE_URL` is set (CI provides a Postgres
  service for this).

See [`../docs/PLAN.md`](../docs/PLAN.md) for the implementation plan.
