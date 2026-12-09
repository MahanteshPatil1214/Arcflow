"""Per-user AI usage accounting: a sliding minute window and a daily quota.

Every row is one generation request that reached the model. Both limits
are derived from the same table with one indexed count each, and the
counts live in the database — they survive restarts and hold across
backend instances. Timestamps are compared as aware UTC values, which
behave identically on PostgreSQL and on SQLite (the test fallback).
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai_usage import AiUsage

RATE_MESSAGE = "AI rate limit reached — wait a moment before generating again"
QUOTA_MESSAGE = "AI quota exhausted for today — try again after midnight UTC"


class AiLimitReached(Exception):
    """The user is over a limit; carries the HTTP detail and Retry-After."""

    def __init__(self, detail: str, retry_after: int) -> None:
        super().__init__(detail)
        self.retry_after = retry_after


def _count_since(db: Session, user_id: str, since: datetime) -> int:
    """How many of the user's requests landed at or after `since`."""
    return (
        db.scalar(
            select(func.count())
            .select_from(AiUsage)
            .where(AiUsage.user_id == user_id, AiUsage.created_at >= since)
        )
        or 0
    )


def ensure_allowed(db: Session, user_id: str) -> None:
    """Raise :class:`AiLimitReached` when the user is over either limit.

    The burst limit (`AI_RATE_LIMIT`) covers the last minute; the quota
    (`AI_DAILY_QUOTA`) covers the current UTC day.
    """
    now = datetime.now(UTC)

    recent = _count_since(db, user_id, now - timedelta(minutes=1))
    if recent >= settings.ai_rate_limit:
        raise AiLimitReached(RATE_MESSAGE, retry_after=60)

    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today = _count_since(db, user_id, day_start)
    if today >= settings.ai_daily_quota:
        seconds_left = int((day_start + timedelta(days=1) - now).total_seconds())
        raise AiLimitReached(QUOTA_MESSAGE, retry_after=max(1, seconds_left))


def record(db: Session, user_id: str) -> None:
    """Count one request that reached the model against the user's usage."""
    db.add(AiUsage(user_id=user_id))
    db.commit()
