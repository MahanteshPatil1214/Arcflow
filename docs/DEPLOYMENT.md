# Deployment & Monitoring (Phase 8.6)

## Production Dockerfiles

### Backend (`backend/Dockerfile`)

- Base image: `python:3.13-slim`
- Installs only runtime dependencies (dev extras excluded)
- Runs as a non-root user (`arcflow`)
- Applies Alembic migrations on startup, then serves with uvicorn
- Includes a `HEALTHCHECK` that polls `GET /health`

### Frontend (`frontend/Dockerfile`)

- Multi-stage build:
  - **builder**: `node:20-alpine`, runs `npm ci` + `npm run build` (Vite)
  - **runner**: `nginx:alpine`, serves the static `dist/` folder
- `VITE_API_URL` is passed as a build arg so the frontend knows the backend origin
- Runs as nginx's default non-root user

## docker-compose.yml

Three services, all with healthchecks:

| Service | Image/Build | Port | Healthcheck |
|---------|-------------|------|-------------|
| `db` | `postgres:17-alpine` | `POSTGRES_PORT` (default 5432) | `pg_isready` |
| `backend` | `./backend/Dockerfile` | `BACKEND_PORT` (default 8000) | `GET /health` |
| `frontend` | `./frontend/Dockerfile` | `FRONTEND_PORT` (default 80) | `GET /` via wget |

Services start in dependency order: `db` → `backend` → `frontend`, each waiting for the previous one's healthcheck.

### Required environment (`.env`)

Copy `.env.example` to `.env` and fill in:

- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` — database credentials
- `POSTGRES_PORT`, `BACKEND_PORT`, `FRONTEND_PORT` — published host ports
- `SECRET_KEY` — JWT signing key (required in production; a random per-process key is generated in dev)
- `CORS_ORIGINS` — comma-separated list of allowed frontend origins
- `ANTHROPIC_API_KEY` — required for AI diagram generation
- `VITE_API_URL` — backend origin the frontend calls (defaults to `http://localhost:8000`)

## Monitoring

### Health endpoints

- `GET /health` — backend liveness (returns `{"status": "ok"}`)
- Database readiness is checked via `pg_isready` inside the `db` container
- Frontend readiness is checked via `wget --spider http://localhost:80/`

All three services have Docker `HEALTHCHECK` instructions, so orchestrators (docker compose, Kubernetes, ECS) can detect and restart unhealthy containers.

### Logs

Container stdout/stderr is the primary log source. With docker compose:

```bash
docker compose logs -f backend   # backend logs
docker compose logs -f frontend  # frontend (nginx) logs
docker compose logs -f db        # database logs
```

In production, forward container logs to your log aggregation system (e.g. CloudWatch, Datadog, ELK) via the logging driver of your choice.

### Metrics

The backend exposes no custom metrics endpoint in v1. Monitor:
- Container restart count (unhealthy containers)
- `/health` response time and status (synthetic probing)
- Database connection count and disk usage (pgdata volume)

## Deployment

```bash
# 1. Configure the environment
cp .env.example .env
# Edit .env with production values (especially POSTGRES_PASSWORD and SECRET_KEY)

# 2. Build and start
docker compose up -d --build

# 3. Verify all services are healthy
docker compose ps

# 4. View logs
docker compose logs -f
```

To stop:

```bash
docker compose down
```

Database data persists in the `pgdata` named volume across restarts.
