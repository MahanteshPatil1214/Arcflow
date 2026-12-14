"""Schemas for project CRUD."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

# ~1 MB of base64 fits any reasonable 320x180 PNG while keeping the
# request body bounded.
THUMBNAIL_MAX_LENGTH = 1_000_000


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    scene: dict[str, Any] | None = Field(default=None)


class ProjectPatch(BaseModel):
    """Partial update: any of the fields may be present."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    scene: dict[str, Any] | None = None
    thumbnail: str | None = Field(default=None, max_length=THUMBNAIL_MAX_LENGTH)


class ProjectSummary(BaseModel):
    """What the dashboard needs — deliberately without the scene."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    owner_id: str
    thumbnail: str | None
    created_at: datetime
    updated_at: datetime


class ProjectOut(ProjectSummary):
    scene: dict[str, Any]


class ProjectDuplicate(BaseModel):
    """Explicit name override for a duplicate (defaults to "<name> (copy)")."""

    name: str | None = Field(default=None, min_length=1, max_length=200)


class ProjectVersionOut(BaseModel):
    """A snapshot header; the scene loads only when the version is restored."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    created_at: datetime
