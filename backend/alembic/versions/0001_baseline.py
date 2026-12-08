"""Baseline schema.

The first migration in the chain: it establishes the revision history
(`alembic upgrade head` runs and stamps `alembic_version`) before any
tables exist. Tables arrive with later revisions — `users` in Phase 4.2,
`projects` in Phase 4.3.

Revision ID: 0001
Revises:
Create Date: 2026-12-07
"""

# revision identifiers, used by Alembic.
revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Upgrade schema: nothing to create yet (baseline)."""


def downgrade() -> None:
    """Downgrade schema: nothing to remove yet (baseline)."""
