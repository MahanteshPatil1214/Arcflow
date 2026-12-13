"""Share links for projects (Phase 7.4).

A share link is an unguessable token tied to one project and one role
(view or edit). Anyone holding the link can access that project with the
granted role — no account required. Links can be revoked at any time,
which instantly cuts access.
"""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ProjectShare(Base):
    """A live share link: `token` is the unguessable secret, `role` is the
    access level it grants on the linked project."""

    __tablename__ = "project_shares"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id: Mapped[str] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    role: Mapped[str] = mapped_column(String(10))  # "view" or "edit"
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
