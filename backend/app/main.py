from fastapi import FastAPI

from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.api.projects import router as projects_router

app = FastAPI(title="Arcflow API", version="0.0.0")

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(projects_router)
