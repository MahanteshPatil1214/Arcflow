# Arcflow

A diagram and whiteboard application (Eraser.io / Excalidraw style) built from scratch.

- **Frontend:** TypeScript, Vite, React (UI only), HTML Canvas 2D
- **Backend:** FastAPI (Python), PostgreSQL, SQLAlchemy, Alembic
- **Node.js** is used only as a frontend build tool, never at runtime.

## Repository structure

```
arcflow/
├── frontend/            # Vite + TS + React (UI) + Canvas engine
│   └── src/{pages,engine,tools,shapes,symbols,collab,templates,ai,dsl,api}
├── backend/             # FastAPI
│   └── app/{api,core,libraries,models,schemas,services,parsers}
├── docs/
│   ├── PLAN.md
│   ├── DIAGRAM_SPEC.md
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

### Frontend to backend

The frontend talks to the API at `http://localhost:8001` by default (set
`VITE_API_URL` in `frontend/.env.local` to change it) and signs requests with
a JWT obtained on the `/login` and `/register` pages. The backend must allow
the frontend origin via `CORS_ORIGINS` (defaults to the Vite dev server).

## Development process

The implementation plan lives in [`docs/PLAN.md`](docs/PLAN.md). Work happens on
`feat/phase-N-*` branches; each phase ends with a pull request into `main`.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

## Canvas tools (Phase 1)

The frontend canvas supports infinite pan/zoom, drawing and inline text editing:

| Action                        | Input                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| Pan                           | Wheel / trackpad scroll, **Space** + drag, middle-button drag, or the Pan tool (**H**) |
| Zoom                          | **Ctrl/Cmd** + wheel (zooms at the cursor)                                             |
| Select tool                   | **V**                                                                                  |
| Rectangle / Ellipse / Diamond | **R** / **O** / **D** — drag to draw                                                   |
| Line / Arrow / Freehand       | **L** / **A** / **F** — drag to draw                                                   |
| Text                          | **T** — click to add, double-click any element to edit its label                       |
| Back to select                | **Escape**                                                                             |

Tools can also be switched with the floating toolbar; the active tool is highlighted.

## Editing (Phase 2)

| Action                      | Input                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| Select                      | Click an element (Select tool, **V**)                                                               |
| Add / remove from selection | **Shift** + click                                                                                   |
| Box select                  | Drag on empty canvas (**Shift** keeps the old selection)                                            |
| Move                        | Drag a selected element (moves the whole selection)                                                 |
| Resize                      | Drag a corner/edge handle (single selection)                                                        |
| Rotate                      | Drag the round handle above (single selection)                                                      |
| Style panel                 | Top-right panel edits stroke, fill, width, font and opacity for the selection                       |
| Bound connectors            | Lines/arrows drawn over a shape attach to its edge and follow it when it moves                      |
| Undo / Redo                 | **Ctrl/Cmd** + **Z** to undo, **Ctrl/Cmd** + **Y** or **Shift** + **Z** to redo                     |
| Copy / Paste / Duplicate    | **Ctrl/Cmd** + **C** / **V** / **D** (pasted copies get fresh ids, one grid step offset)            |
| Delete                      | **Delete** or **Backspace**                                                                         |
| Group / Ungroup             | **Ctrl/Cmd** + **G** / **Ctrl/Cmd** + **Shift** + **G** — clicking a member selects the whole group |
| Z-order                     | **Ctrl/Cmd** + **]** / **[** moves a layer up/down; add **Shift** for front/back                    |
| Snap to grid                | **Ctrl/Cmd** + **'** toggles 10-unit snapping for drawing and moves                                 |
| Export                      | **Export PNG** / **Export SVG** / **Export JSON** in the top-left file bar downloads the scene      |
| Import                      | **Import JSON** in the file bar replaces the scene with a previously exported JSON file             |

## Symbols (Phase 3)

The left sidebar is the symbol library. Available sets: **Flowchart**
(process, decision, terminator, database, document, ...), **UML** (class,
object, interface, actor, use case, ...), **ER** (entities, relationships,
attributes), cloud sections for **AWS**, **Azure**, **Google Cloud**,
**Kubernetes** and **Docker** (original glyphs — see
[docs/ICON_LICENSES.md](docs/ICON_LICENSES.md)), plus a small **Basics**
set.

| Action         | Input                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Browse         | Symbols are grouped into sections by category                                                                                       |
| Search         | Type in the sidebar's search box — matches names, tags and categories                                                               |
| General icons  | A search also covers the Lucide icon library (1000+ icons) under an **Icons** section; the icon data is lazy-loaded on first search |
| Place a symbol | Drag it from the sidebar onto the canvas (the symbol is centred on the drop point)                                                  |

The catalog itself is served by the API (`GET /libraries/symbols`); the
editor fetches it when the sidebar opens and falls back to its bundled copy
if the backend is unreachable, so symbols work offline too.

## Accounts and projects (Phase 4)

Sign in or create an account at `/login` / `/register`; the dashboard at
`/projects` manages your diagrams, and opening one loads the editor at
`/projects/<id>`.

| Action               | How                                                                        |
| -------------------- | -------------------------------------------------------------------------- |
| Register / sign in   | `/register` / `/login` (the editor's **Sign in** chip links there)         |
| Create a project     | Type a name in the dashboard and press **New project**                     |
| Open a project       | Click its name on the dashboard                                            |
| Rename a project     | **Rename** → edit inline → **Save**                                        |
| Duplicate a project  | **Duplicate** — copies the scene and thumbnail into a new "(copy)" project |
| Delete a project     | **Delete**, then **Confirm delete** (two-step, no dialog)                  |
| Save a version       | **Save version** in the editor header snapshots the current state          |
| Restore an old state | **History** → **Restore** on a snapshot                                    |
| Sign out             | The account chip in the top-right corner                                   |

Every project card shows a **thumbnail**: the last rendered PNG of the scene,
sent along with each autosave (projects not yet edited show a placeholder).

The editor **autosaves**: committed changes are written to the server about a
second after the last edit (and flushed if you leave the page), so reloading
always shows your latest saved work. The header indicator reports the state:
_Unsaved changes_ → _Saving…_ → _All changes saved_ (with **Retry save** if
a save fails).

**Version history** keeps you safe: besides explicit snapshots, the server
auto-checkpoints the state a save is about to overwrite — at most once every
five minutes, so autosave never floods the list. Restoring snapshots the state
it replaces first, so a restore is itself undoable.

## Diagram as code (Phase 5)

A diagram can be written as text and rendered on the canvas. The language is
line-oriented — one statement per line:

```
// services
group backend  label: "Backend"
node api   API Gateway   group: backend
node db    label: "PostgreSQL"  shape: cylinder
node ddb   icon: aws/database  label: "DynamoDB"
edge api -> db  queries
style service  fill: "#dbeafe"  stroke: "#2563eb"
node legacy  label: "Old Billing"  style: service
client > api > db            // chain shorthand: nodes + edges in one line
```

Statements are `node`, `edge`, `group`, `in` and `style`, plus the `a > b > c`
chain shorthand; ids are unique, edges must reference declared nodes (chains
auto-declare), and no statement carries coordinates — positions come from the
deterministic auto-layout service. The parser is a Lark grammar on the backend
(`backend/app/parsers/`) exposed through `POST /diagrams/parse`. The full
grammar, key reference, layout rules and error codes live in
[`docs/DIAGRAM_SPEC.md`](docs/DIAGRAM_SPEC.md).

Open **Code** in the editor for a split pane: the source on the left, a live
preview on the right. Edits are parsed after a short pause and the preview
updates as you type; while the source is invalid the offending lines are
marked, each diagnostic is listed with its line number, and the last valid
rendering stays on screen. The draft is stored per project in the browser, so
a reload brings the text back.

**Generate to canvas** is the one-way sync from code to canvas (v1): it
replaces the entire scene with the last diagram that parsed — exactly the one
shown in the preview — autosaves it (so the state it overwrites is
checkpointed into version history, like any other save) and returns to the
canvas. The sync never runs in reverse: canvas edits are not translated back
into source. The button stays disabled until a diagram has parsed
successfully.

## AI generation (Phase 6)

Open **AI** in the editor header, describe the diagram and press **Generate
diagram**. The backend asks Claude for Diagram DSL source, validates it with
the same parser and layout service as the Code view — retrying with the
parse error as feedback — and returns the source plus its laid-out picture.
The result replaces the canvas scene and autosaves, and the source lands in
the Code view's draft, so **Code** shows exactly what was generated.

The feature needs `ANTHROPIC_API_KEY` in `.env` (see `.env.example`;
`ANTHROPIC_MODEL` overrides the default model). Failures stay visible in the
panel: a missing key reports _AI generation is not configured_, and provider
problems or output that never parses show as an error with the prompt kept
for a retry. Closing the panel cancels the outcome — a late reply never
touches the canvas.

Generation is limited per user: `AI_RATE_LIMIT` requests per sliding minute
(default 10) and `AI_DAILY_QUOTA` per UTC day (default 100) — over either
the panel shows the limit message, and the response carries a `Retry-After`
saying when a retry may succeed.

## Real-time collaboration (Phase 7)

Every open editor can hold a WebSocket to `WS /ws/projects/<id>` — the same
JWT the REST API uses, passed as `?token=` because browsers cannot set an
Authorization header on a socket. The server welcomes each connection, keeps
it alive with a heartbeat ping (`WS_HEARTBEAT_SECONDS`, default 30) and
tracks one room per project: a socket that fails auth or does not own the
project is closed with 4401/4404 and never joins a room.

Edits then sync live: the scene is a Yjs document (`yjs` in the browser,
`pycrdt` on the server) spoken over the socket in the y-websocket wire
format — `[type][subtype][varint][payload]`, type 0 sync and type 1
awareness. The server opens each handshake with a sync step1, applies
incoming updates to the project's shared document and relays them to the
rest of the room, so a shape drawn in one browser appears in every other
browser on that project. The CRDT merges concurrent edits per element —
adds and edits from two browsers at once all survive — and awareness
frames carry presence: each browser publishes its identity and pointer,
so every other browser draws that person's cursor and lists them as an
avatar in the header (Phase 7.3). The server remembers each socket's
latest awareness frame and replays it to late joiners so no cursor is
ever missed.

Projects can be shared with view or edit links (Phase 7.4): the owner
mints unguessable share tokens through `POST /projects/<id>/shares`,
and the server enforces the role on the project routes and the
collaboration socket — a view link reads but cannot write, an edit link
reads and writes, and a revoked link stops working at once. The shared
document lives in memory for now; Phase 7.5 persists it.

## Templates gallery (Phase 8.1)

The dashboard offers a "Start from a template" button that opens a gallery
of starter diagrams: a flowchart, a system architecture layout and a UML
class diagram. Choosing one creates a new project initialized with the
template's scene and opens it in the editor, so you never have to start
from a blank canvas.

## Deployment (Phase 8.6)

Production Dockerfiles are provided for both services:

- `backend/Dockerfile` — Python runtime, non-root user, runs migrations
  then serves with uvicorn (`HEALTHCHECK` on `GET /health`)
- `frontend/Dockerfile` — multi-stage: Vite build on `node:20-alpine`,
  static files served by `nginx:alpine`

`docker-compose.yml` orchestrates `db`, `backend`, and `frontend` with
healthchecks and ordered startup. Copy `.env.example` to `.env`, set
`POSTGRES_PASSWORD` and `SECRET_KEY`, then run:

```bash
docker compose up -d --build
```

See `docs/DEPLOYMENT.md` for the full deployment and monitoring guide.

## License

MIT — see [LICENSE](LICENSE).
