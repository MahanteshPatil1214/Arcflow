from fastapi import FastAPI

from app.api.health import router as health_router

app = FastAPI(title="Arcflow API", version="0.0.0")

app.include_router(health_router)
