"""sponsor accounts + match-winner rewards

Revision ID: 0006_sponsor
Revises: 0005_takes
Create Date: 2026-06-01

Adds the sponsor self-service portal:
  - sponsor_accounts: email/password login for sponsor companies, gated by
    admin approval (status pending -> approved/suspended).
  - match_rewards: a prize a sponsor offers to the winner(s) of one match.
    Created pending; shown to users only after an admin approves it.
"""
from typing import Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_sponsor"
down_revision: Union[str, None] = "0005_takes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sponsor_accounts",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("company_name", sa.String(120), nullable=False),
        sa.Column("contact_name", sa.String(120), nullable=True),
        sa.Column("logo_url", sa.String(500), nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_sponsor_accounts_email", "sponsor_accounts", ["email"], unique=True)
    op.create_index("ix_sponsor_accounts_status", "sponsor_accounts", ["status"])

    op.create_table(
        "match_rewards",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("sponsor_account_id", sa.BigInteger, sa.ForeignKey("sponsor_accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("match_id", sa.BigInteger, sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("description", sa.Text, nullable=True),
        sa.Column("type", sa.String(20), nullable=False, server_default="voucher"),
        sa.Column("image_url", sa.String(500), nullable=True),
        sa.Column("quantity", sa.Integer, nullable=False, server_default="1"),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("admin_notes", sa.Text, nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_match_rewards_sponsor", "match_rewards", ["sponsor_account_id"])
    op.create_index("ix_match_rewards_match_status", "match_rewards", ["match_id", "status"])
    op.create_index("ix_match_rewards_status", "match_rewards", ["status"])


def downgrade() -> None:
    op.drop_index("ix_match_rewards_status", table_name="match_rewards")
    op.drop_index("ix_match_rewards_match_status", table_name="match_rewards")
    op.drop_index("ix_match_rewards_sponsor", table_name="match_rewards")
    op.drop_table("match_rewards")
    op.drop_index("ix_sponsor_accounts_status", table_name="sponsor_accounts")
    op.drop_index("ix_sponsor_accounts_email", table_name="sponsor_accounts")
    op.drop_table("sponsor_accounts")
