"""Project (diagram) owned by a user."""

import uuid
from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def empty_scene() -> dict:
    """The initial scene: the frontend's plain-JSON document model."""
    return {"elements": []}


class Project(Base):
    """A diagram document. `scene` is JSONB on PostgreSQL and JSON on
    SQLite (the test fallback), so migrations stay portable."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    name: Mapped[str] = mapped_column(String(200))
    owner_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    scene: Mapped[dict] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        default=empty_scene,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
