"""Schemas for project share links (Phase 7.4)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ShareRole = Literal["view", "edit"]


class ShareCreate(BaseModel):
    role: ShareRole = Field(default="view")


class ShareOut(BaseModel):
    """A live share link, including the URL a recipient opens."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    token: str
    role: ShareRole
    created_at: datetime
    url: str


class ShareList(BaseModel):
    items: list[ShareOut]
