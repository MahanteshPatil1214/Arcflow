"""AI generation usage: one row per request that reached the model (Phase 6.4)."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AiUsage(Base):
    """One counted AI generation request.

    Feeds both per-user limits in `app/services/ai_usage.py`: a sliding
    minute window (burst) and a UTC-day quota. Rows are cheap and bounded
    by the quota itself, so counting is a single indexed query.
    """

    __tablename__ = "ai_usage"
    __table_args__ = (Index("ix_ai_usage_user_id_created_at", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
