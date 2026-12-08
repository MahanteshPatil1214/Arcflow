# Arcflow frontend

Vite + React + TypeScript UI and HTML Canvas 2D engine.

## Commands

| Command                | Description                         |
| ---------------------- | ----------------------------------- |
| `npm run dev`          | Start the dev server                |
| `npm run build`        | Type-check and build for production |
| `npm run lint`         | Run ESLint                          |
| `npm test`             | Run Vitest tests                    |
| `npm run format`       | Format with Prettier                |
| `npm run format:check` | Check formatting                    |

## Auth and API

- `src/api/client.ts` — typed fetch wrapper for the backend: JSON bodies,
  bearer tokens from `src/api/tokenStore.ts` (localStorage), non-2xx responses
  surfaced as `ApiError` with the backend's `detail` message.
- `src/auth/` — `AuthProvider` restores the session from the stored JWT on
  load (`GET /auth/me`) and exposes `signIn` / `signUp` / `signOut`.
- `src/pages/LoginPage.tsx`, `src/pages/RegisterPage.tsx` — the auth screens.
- `src/pages/DashboardPage.tsx` — `/projects`: list (with thumbnails), create,
  duplicate, inline rename and two-step delete.
- `src/pages/EditorPage.tsx` — `/projects/:id`: loads the project and opens
  the canvas; the header also holds **Save version** and the **History**
  panel (list + restore). `src/auth/RequireAuth.tsx` guards both routes
  (signed-out visitors are redirected to `/login`).
- `src/hooks/useAutosave.ts` — debounced autosave behind the editor's save
  indicator: batches committed element changes, PATCHes the scene (plus a
  freshly rendered thumbnail) after `AUTOSAVE_DELAY_MS` of quiet, keeps
  changes made during an in-flight save and flushes pending work on unmount.
- `src/thumbnails/generateThumbnail.ts` — renders the scene to a small PNG
  data URL with the same drawing code as the canvas; returns `null` (and the
  dashboard shows a placeholder) when no 2D canvas is available.
- `src/api/symbols.ts` — `fetchSymbols()` loads the catalog from
  `GET /libraries/symbols`; `SymbolSidebar` shows the bundled copy
  immediately and swaps in the API's version (keeping the bundled one if the
  request fails). After editing a symbol set, re-export the JSON the backend
  serves: `$env:EXPORT_SYMBOLS = '1'; npx vitest run src/symbols/exportCatalog.test.ts`.

Routes: `/login`, `/register`, `/` (redirects to `/projects`), `/projects`
(dashboard) and `/projects/:id` (editor).

The API origin defaults to `http://localhost:8001`; override it with
`VITE_API_URL` (e.g. in `frontend/.env.local`).

See [`../docs/PLAN.md`](../docs/PLAN.md) for the implementation plan.
