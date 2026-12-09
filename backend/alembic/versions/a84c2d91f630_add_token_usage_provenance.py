"""Add token usage provenance columns.

Revision ID: a84c2d91f630
Revises: 17a60169010f
"""

from alembic import op
import sqlalchemy as sa


revision = "a84c2d91f630"
down_revision = "17a60169010f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "llm_requests",
        sa.Column(
            "input_tokens_source",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'unavailable'"),
        ),
    )

    op.add_column(
        "llm_requests",
        sa.Column(
            "output_tokens_source",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'unavailable'"),
        ),
    )

    op.add_column(
        "llm_requests",
        sa.Column(
            "total_tokens_source",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'unavailable'"),
        ),
    )


def downgrade() -> None:
    op.drop_column("llm_requests", "total_tokens_source")
    op.drop_column("llm_requests", "output_tokens_source")
    op.drop_column("llm_requests", "input_tokens_source")
