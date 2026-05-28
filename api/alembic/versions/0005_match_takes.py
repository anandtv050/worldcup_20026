"""user-typed hot takes (match_takes)

Revision ID: 0005_takes
Revises: 0004_text
Create Date: 2026-05-28

A separate, simple table for user-typed "hot takes" on a match. Different
shape from the existing admin-only hot_takes (which has opens/closes/points/
resolution). These are free-form public predictions any user can type.
"""
from typing import Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_takes"
down_revision: Union[str, None] = "0004_text"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "match_takes",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("match_id", sa.BigInteger, sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("body", sa.String(280), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_match_takes_match", "match_takes", ["match_id", "created_at"])
    op.create_index("ix_match_takes_user", "match_takes", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_match_takes_user", table_name="match_takes")
    op.drop_index("ix_match_takes_match", table_name="match_takes")
    op.drop_table("match_takes")
