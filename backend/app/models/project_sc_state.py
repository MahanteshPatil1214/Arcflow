"""Persisted CRDT document state (Phase 7.5).

Each project's shared Yjs document is also written here so the scene
survives a server restart. The stored value is a full Yjs update
(`Doc.get_update(EMPTY_STATE)`) that `Doc.apply_update` replays into a
fresh document.
"""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, LargeBinary, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ProjectScState(Base):
    """The last persisted state of a project's shared CRDT document.

    `project_id` is the primary key: there is exactly one shared document
    per project, so one row holds its latest state.
    """

    __tablename__ = "project_sc_state"

    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="CASCADE"),
        primary_key=True,
    )
    state: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )
