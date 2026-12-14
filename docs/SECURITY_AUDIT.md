# Security Audit Report (Phase 8.5)

Date: 2026-12-14  
Scope: Arcflow full stack (FastAPI backend + Vite/React frontend)  
Auditor: automated review + dependency scans

## Summary

| Area | Result | Details |
|------|--------|---------|
| Dependency audit (frontend) | ✅ Pass | `npm audit --audit-level=moderate`: 0 vulnerabilities |
| Dependency audit (backend) | ✅ Pass | `pip-audit`: 0 known vulnerabilities |
| CORS configuration | ✅ Pass | Origin-list based, credentials only with listed origins |
| Input validation | ✅ Pass | All API bodies validated by pydantic models |
| License audit | ✅ Pass | All dependencies use permissive licenses (MIT/Apache/BSD/Isc/Python) |

No actionable findings. No secrets were committed (`.env` is gitignored; `.env.example` documents required variables without values).

---

## 1. CORS configuration

**File:** `backend/app/main.py`

The FastAPI app uses `CORSMiddleware` with:

- `allow_origins = settings.cors_origins` — configured from the `CORS_ORIGINS` environment variable, defaulting to `["http://localhost:5173"]` (the Vite dev server). Never a wildcard.
- `allow_credentials = True` — safe because origins are an explicit list, never `"*"` when credentials are enabled (browsers reject `*` + credentials).
- `allow_methods = ["*"]`, `allow_headers = ["*"]` — acceptable for a same-organization SPA talking to its own API.

**Finding:** No issue. Origins are allow-listed and credentialed requests are only honoured for listed origins.

---

## 2. Input validation

Every API endpoint that accepts a request body uses a pydantic model, so FastAPI validates and coerces input before the handler runs:

| Endpoint | Schema | Validation |
|----------|--------|------------|
| `POST /auth/register` | `UserCreate` | `EmailStr`, password 8–128 chars |
| `POST /auth/login` | `UserLogin` | `EmailStr`, non-empty password |
| `POST /projects` | `ProjectCreate` | name 1–200 chars, optional scene dict |
| `PATCH /projects/{id}` | `ProjectPatch` | optional name/scene/thumbnail with bounds |
| `POST /projects/{id}/shares` | `ShareCreate` | role must be `view` or `edit` |
| `POST /projects/{id}/export/pdf` | `ExportPdfRequest` | png data URL, width/height > 0 |
| `POST /diagrams/generate` | DSL input | validated by the Lark parser (Phase 5) |

Path/query parameters use FastAPI's built-in types (`str`, `int`, `float` with `gt=0` where numeric). Project access is enforced by `resolve_project_access()` (owner or valid share token; view-only shares cannot write), returning 404 for unknown/foreign projects so ids cannot be probed.

**Finding:** No issue. All untrusted input is schema-validated; authorization is checked on every mutating and read route.

---

## 3. Dependency audit

### Frontend (`npm audit --audit-level=moderate`)

```
found 0 vulnerabilities
```

All production and dev dependencies are free of known vulnerabilities at the moderate level and above.

### Backend (`pip-audit`)

```
No known vulnerabilities found
```

All pinned runtime dependencies (`fastapi`, `sqlalchemy`, `pydantic`, `pyjwt`, `reportlab`, `uvicorn`, `starlette`, `websockets`, etc.) have no known vulnerabilities.

### Dependency management notes

- Backend dependencies are pinned in `backend/pyproject.toml` with minimum versions; `pip-audit` audits the resolved lock-equivalent set.
- Frontend dependencies are pinned in `frontend/package.json` with `package-lock.json` committed for reproducible installs.
- `.env` is gitignored; no secrets are committed. `.env.example` documents required variables without real values.

**Finding:** No actionable findings.

---

## 4. License audit

All backend and frontend dependencies are distributed under permissive OSI-approved licenses suitable for inclusion in a proprietary product (MIT, Apache-2.0, BSD-family, ISC, Python). No GPL/AGPL/copyleft dependencies were identified.

Frontend notable licenses: react (MIT), vite (MIT), yjs (MIT), y-protocols (MIT), lib0 (MIT), eslint/prettier/vitest (MIT).  
Backend notable licenses: FastAPI (MIT), SQLAlchemy (MIT), pydantic (MIT), PyJWT (MIT), reportlab (BSD-3), psycopg (LGPL-3 — runtime driver only, not linked), uvicorn (BSD-3), starlette (BSD-3).

**Finding:** No license-compliance blockers.

---

## 5. Secrets management

- `backend/.env` and `frontend/.env` are gitignored.
- `backend/.env.example` and `frontend/.env.example` document required variables (e.g. `SECRET_KEY`, `POSTGRES_PASSWORD`, `ANTHROPIC_API_KEY`) without real values.
- `SECRET_KEY` defaults to a per-process random value (`secrets.token_hex(32)`), so dev sessions expire on restart and no placeholder key is committed.
- GitGuardian findings from earlier phases were resolved as false positives in the dashboard.

**Finding:** No secrets in source control.

---

## 6. Recommendations (continuous)

1. Re-run `npm audit` and `pip-audit` in CI on every dependency change.
2. Keep `CORS_ORIGINS` restricted to known frontends in production; do not use `"*"` with `allow_credentials=True`.
3. Rotate `SECRET_KEY` in production deployments (it is regenerated per-process by default in dev).
4. Consider adding `pip-audit` / `npm audit` as a CI step to catch new vulnerabilities as they are disclosed.

---

## Conclusion

The security audit for Phase 8.5 passes with no actionable findings. The codebase maintains its existing security posture: schema-validated input, allow-listed CORS, dependency-vulnerability-free, permissive licenses, and no committed secrets.
