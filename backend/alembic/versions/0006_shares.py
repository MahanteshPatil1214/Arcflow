"""share links

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema: the project_shares table behind share links with
    view and edit roles (Phase 7.4)."""
    op.create_table(
        "project_shares",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column("token", sa.String(length=64), nullable=False),
        sa.Column("role", sa.String(length=10), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["projects.id"],
            name=op.f("fk_project_shares_project_id_projects"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_project_shares")),
    )
    op.create_index(
        op.f("ix_project_shares_project_id"),
        "project_shares",
        ["project_id"],
        unique=False,
    )
    op.create_index(op.f("ix_project_shares_token"), "project_shares", ["token"], unique=True)


def downgrade() -> None:
    """Downgrade schema: drop the share table."""
    op.drop_index(op.f("ix_project_shares_token"), table_name="project_shares")
    op.drop_index(op.f("ix_project_shares_project_id"), table_name="project_shares")
    op.drop_table("project_shares")
