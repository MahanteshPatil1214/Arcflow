# Arcflow backend

FastAPI service for Arcflow.

## Commands

Run these from `backend/`:

| Command                                | Description                     |
| -------------------------------------- | ------------------------------- |
| `pip install -e ".[dev]"`              | Install app + dev tools         |
| `uvicorn app.main:app --reload`        | Dev server at `:8000` (`/health`) |
| `pytest`                               | Run tests                       |
| `ruff check .`                         | Lint                            |
| `ruff format .`                        | Format                          |

See [`../docs/PLAN.md`](../docs/PLAN.md) for the implementation plan.
