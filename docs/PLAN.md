# Arcflow: Implementation Plan

A diagram and whiteboard application (Eraser.io / Excalidraw style) built from scratch.

- **Frontend:** TypeScript, Vite, React (UI only), HTML Canvas 2D
- **Backend:** FastAPI (Python), PostgreSQL, SQLAlchemy, Alembic
- **Node.js** is used only as a frontend build tool, never at runtime.

---

## Rules for the coding agent

1. Work on one subtask at a time, in order. Do not start the next one until the current one is done.
2. A subtask is done only when its **Done when** check passes (tests, lint, and any manual check listed).
3. After each subtask run:
   ```
   git add -A
   git commit -m "<commit message given for the subtask>"
   git push origin <current-branch>
   ```
4. Branch pattern: `feat/phase-N-name`. At the end of each phase, open a PR into `main` and stop for review.
5. Use Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`, `ci:`, `perf:`).
6. Never commit secrets. Use `.env` (gitignored) and keep `.env.example` updated.
7. Add or update tests with every subtask and keep the README current.
8. If a subtask fails its check, fix it before committing. Never commit failing lint or tests.

## Repo structure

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

## Architecture principles

- **Document model:** a plain JSON list of elements (`{id, type, x, y, w, h, rotation, style, text, from, to}`). Everything else is derived from it.
- **Renderer:** takes the model plus the camera (pan and zoom) and draws it. Each shape type has its own `draw()` and `hitTest()`.
- **Tools:** a state machine (select, shape, pan, text) that handles input and edits the model.
- Keeping the model as plain JSON gives save/load, undo/redo and collaboration almost for free.

---

## Phase 0: Setup  (branch: `feat/phase-0-setup`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 0.1 | Create repo, `.gitignore`, README, LICENSE, `main` branch protection | Repo is on GitHub with an initial README | `chore: initialize repository` |
| 0.2 | Scaffold frontend with Vite + TS + React, ESLint, Prettier, Vitest | `npm run dev`, `lint`, `test` pass | `chore(frontend): scaffold vite typescript app` |
| 0.3 | Scaffold backend with FastAPI, `pyproject.toml`, Ruff, Pytest, `/health` endpoint | `pytest` passes, `/health` returns 200 | `chore(backend): scaffold fastapi app` |
| 0.4 | Add docker-compose with PostgreSQL and the backend | `docker compose up` starts both | `chore: add docker compose with postgres` |
| 0.5 | Add GitHub Actions CI running lint and tests for both apps | CI is green on push | `ci: add github actions for frontend and backend` |

## Phase 1: Canvas engine  (branch: `feat/phase-1-canvas`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 1.1 | Define document model types (`Element`, `Scene`, `Style`) and an ID generator | Types compile, unit tests pass | `feat(engine): define document model types` |
| 1.2 | Canvas component with camera (pan via space+drag or wheel, zoom at cursor) and grid background | Smooth infinite pan and zoom | `feat(engine): infinite canvas with pan and zoom` |
| 1.3 | Render loop and shape registry (`draw` and `hitTest` per type) | Hardcoded shapes render | `feat(engine): renderer and shape registry` |
| 1.4 | Shapes: rectangle, ellipse, diamond | All draw and hit-test correctly | `feat(shapes): rectangle ellipse diamond` |
| 1.5 | Shapes: line, arrow, freehand | Each can be drawn with its tool | `feat(shapes): line arrow freehand` |
| 1.6 | Text elements with inline editing and in-shape labels | Double-click to edit text | `feat(shapes): text and labels` |
| 1.7 | Tool state machine (select, shape, pan, text) and toolbar UI | Tools switch via toolbar and hotkeys | `feat(tools): tool state machine and toolbar` |

## Phase 2: Editing features  (branch: `feat/phase-2-editing`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 2.1 | Selection: click, shift-click, box-select, move | Multi-select and drag work | `feat(select): selection and move` |
| 2.2 | Resize and rotate handles | Handles work on all shapes | `feat(select): resize and rotate` |
| 2.3 | Style panel: stroke, fill, width, font, opacity | Changes apply to the selection | `feat(ui): style properties panel` |
| 2.4 | Connectors that bind to shape edges and follow when shapes move | Moving a box keeps arrows attached | `feat(connectors): bound arrows` |
| 2.5 | Undo/redo (patch or snapshot history) | Ctrl+Z / Ctrl+Y work across all actions | `feat(history): undo redo` |
| 2.6 | Copy, paste, duplicate, delete, group, ungroup, z-order, snap-to-grid | Shortcuts work | `feat(editing): clipboard grouping z-order snapping` |
| 2.7 | Export PNG, SVG, JSON; import JSON | Round-trip import/export works | `feat(export): png svg json import export` |

## Phase 3: Symbol library  (branch: `feat/phase-3-symbols`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 3.1 | Define symbol format (SVG plus name, category, tags) and a `symbol` element type | A symbol renders on the canvas | `feat(symbols): symbol element type` |
| 3.2 | Sidebar with categories, search, drag-to-canvas | Dragging places a symbol | `feat(ui): symbol library sidebar` |
| 3.3 | Flowchart set (process, decision, terminator, database, document, etc.) | Set appears in the sidebar | `feat(symbols): flowchart set` |
| 3.4 | UML and ER sets | Sets appear and can be placed | `feat(symbols): uml and er sets` |
| 3.5 | Cloud and architecture sets (AWS, Azure, GCP, Kubernetes, Docker). Check each vendor's license first | `docs/ICON_LICENSES.md` exists | `feat(symbols): cloud icon sets` |
| 3.6 | Integrate Iconify or Lucide for general icons, lazy-loaded | Icon search works | `feat(symbols): general icon search` |

## Phase 4: Backend, auth and projects  (branch: `feat/phase-4-backend`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 4.1 | SQLAlchemy and Alembic with a Postgres connection | First migration runs | `feat(backend): database and migrations` |
| 4.2 | `User` model, register and login endpoints, password hashing, JWT | Auth tests pass | `feat(auth): register login jwt` |
| 4.3 | `Project` model and CRUD endpoints (scene as JSONB), owner-only access | CRUD tests pass | `feat(api): project crud` |
| 4.4 | Frontend login and register pages, token store, API client | You can log in from the UI | `feat(frontend): auth pages and api client` |
| 4.5 | Project dashboard (list, create, rename, delete) and editor route | Dashboard works end to end | `feat(frontend): project dashboard` |
| 4.6 | Autosave with debounce, save indicator, load project into canvas | Reload keeps your work | `feat: autosave and project loading` |
| 4.7 | Thumbnails, project duplication, version history | Thumbnails show on the dashboard | `feat: thumbnails and versions` |
| 4.8 | Move symbol metadata to the backend: `GET /libraries/symbols`; frontend loads from the API | Symbols load from the API | `feat(api): symbol library endpoint` |

## Phase 5: Diagram as code  (branch: `feat/phase-5-dsl`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 5.1 | Write the DSL spec (e.g. `A > B > C`, groups, labels, icons) in `docs/DSL.md` | Spec is reviewed | `docs: diagram dsl specification` |
| 5.2 | Lark grammar and parser outputting an AST, with tests | Valid and invalid inputs are tested | `feat(parser): dsl grammar and ast` |
| 5.3 | Auto-layout service (Graphviz or networkx) turning the AST into positioned elements | Layout output is deterministic | `feat(layout): auto layout service` |
| 5.4 | `POST /diagrams/parse` endpoint | API tests pass | `feat(api): diagram parse endpoint` |
| 5.5 | Split-pane code editor (Monaco or CodeMirror) with debounced live preview | Typing updates the diagram | `feat(frontend): code editor with live preview` |
| 5.6 | Code-to-canvas sync (v1: a one-way "generate to canvas" button; document behavior) | Behavior is documented | `feat: code to canvas sync` |

## Phase 6: AI generation  (branch: `feat/phase-6-ai`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 6.1 | AI service wrapper (Anthropic SDK), key from env, DSL-only system prompt | Unit test passes with a mock | `feat(ai): llm service wrapper` |
| 6.2 | `POST /diagrams/generate`: validate LLM output via the parser, retry on failure | Invalid output is handled | `feat(api): ai diagram generation` |
| 6.3 | Frontend prompt box with loading and error states | A prompt creates a diagram | `feat(frontend): ai prompt ui` |
| 6.4 | Rate limiting and per-user usage quotas | Limits are enforced and tested | `feat: ai rate limits` |

## Phase 7: Real-time collaboration  (branch: `feat/phase-7-collab`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 7.1 | WebSocket endpoint with auth and per-project rooms | Two clients connect | `feat(collab): websocket rooms` |
| 7.2 | Sync the scene with Yjs and `pycrdt` | Edits sync between 2 browsers | `feat(collab): crdt scene sync` |
| 7.3 | Presence: live cursors and user avatars | Cursors show | `feat(collab): presence cursors` |
| 7.4 | Share links with view and edit roles | Permissions are enforced | `feat: sharing and permissions` |
| 7.5 | Persist CRDT state to the database | State survives a restart | `feat(collab): persistence` |

## Phase 8: Polish and launch  (branch: `feat/phase-8-launch`)

| # | Subtask | Done when | Commit message |
|---|---|---|---|
| 8.1 | Templates gallery | Users can start from a template | `feat: templates` |
| 8.2 | Dark mode, shortcut help, responsive and touch support | Works on mobile and tablet | `feat(ui): dark mode shortcuts touch` |
| 8.3 | Server-side PDF export | PDF matches the canvas | `feat(export): pdf` |
| 8.4 | Performance: viewport culling and offscreen cache, tested with 5,000 shapes | Defined FPS target is met | `perf(engine): culling and caching` |
| 8.5 | Security pass: CORS, input validation, dependency audit, license audit | Report is in `docs/` | `chore: security and license audit` |
| 8.6 | Production Dockerfiles, deployment config, monitoring | Staging deploy is live | `chore: production deployment` |
| 8.7 | Billing and plans (Stripe), if selling | Test payment succeeds | `feat: subscriptions` |

---

## Prompt to give your coding agent

> Follow `docs/PLAN.md` strictly. Do one subtask at a time. When a subtask's "Done when" condition passes, run lint and tests, commit with the exact message given, and push to the current phase branch. Stop and report after each phase so I can review the PR.
