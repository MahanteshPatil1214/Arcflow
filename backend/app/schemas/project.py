"""Schemas for project CRUD."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class ProjectPatch(BaseModel):
    """Partial update: either or both fields may be present."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    scene: dict[str, Any] | None = None


class ProjectSummary(BaseModel):
    """What the dashboard needs — deliberately without the scene."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    owner_id: str
    created_at: datetime
    updated_at: datetime


class ProjectOut(ProjectSummary):
    scene: dict[str, Any]
