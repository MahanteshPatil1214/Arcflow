# Arcflow

A diagram and whiteboard application (Eraser.io / Excalidraw style) built from scratch.

- **Frontend:** TypeScript, Vite, React (UI only), HTML Canvas 2D
- **Backend:** FastAPI (Python), PostgreSQL, SQLAlchemy, Alembic
- **Node.js** is used only as a frontend build tool, never at runtime.

## Repository structure

```
arcflow/
├── frontend/            # Vite + TS + React (UI) + Canvas engine
│   └── src/{engine,tools,shapes,ui,store,api}
├── backend/             # FastAPI
│   └── app/{api,core,models,schemas,services,parsers}
├── docs/
│   ├── PLAN.md
│   ├── DSL.md
│   └── ICON_LICENSES.md
├── docker-compose.yml
└── README.md
```

## Getting started

### Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- Docker (for PostgreSQL and the full stack)

### Frontend

```bash
cd frontend
npm install
npm run dev        # start dev server
npm run lint       # eslint
npm test           # vitest
```

### Backend

```bash
cd backend
pip install -e ".[dev]"
uvicorn app.main:app --reload   # dev server at http://127.0.0.1:8000
pytest                          # tests (includes GET /health -> 200)
ruff check .                    # lint
```

### Full stack with Docker

```bash
cp .env.example .env       # set POSTGRES_PASSWORD first (never committed)
docker compose up --build   # PostgreSQL + backend
```

## Development process

The implementation plan lives in [`docs/PLAN.md`](docs/PLAN.md). Work happens on
`feat/phase-N-*` branches; each phase ends with a pull request into `main`.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

## Canvas tools (Phase 1)

The frontend canvas supports infinite pan/zoom, drawing and inline text editing:

| Action | Input |
|---|---|
| Pan | Wheel / trackpad scroll, **Space** + drag, middle-button drag, or the Pan tool (**H**) |
| Zoom | **Ctrl/Cmd** + wheel (zooms at the cursor) |
| Select tool | **V** |
| Rectangle / Ellipse / Diamond | **R** / **O** / **D** — drag to draw |
| Line / Arrow / Freehand | **L** / **A** / **F** — drag to draw |
| Text | **T** — click to add, double-click any element to edit its label |
| Back to select | **Escape** |

Tools can also be switched with the floating toolbar; the active tool is highlighted.

## License

MIT — see [LICENSE](LICENSE).
