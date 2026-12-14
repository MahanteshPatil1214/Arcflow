from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.collab import router as collab_router
from app.api.diagrams import router as diagrams_router
from app.api.export import router as export_router
from app.api.health import router as health_router
from app.api.libraries import router as libraries_router
from app.api.projects import router as projects_router
from app.api.shares import router as shares_router
from app.core.config import settings

app = FastAPI(title="Arcflow API", version="0.0.0")

# The frontend runs on another origin in dev (Vite on :5173), so browsers
# need CORS approval before they may send the Authorization header.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(libraries_router)
app.include_router(projects_router)
app.include_router(diagrams_router)
app.include_router(collab_router)
app.include_router(shares_router)
app.include_router(export_router)
