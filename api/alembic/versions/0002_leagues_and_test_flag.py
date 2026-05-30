"""user_teams (friend leagues) + matches.is_test flag

Revision ID: 0002_leagues
Revises: 0001_initial
Create Date: 2026-05-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_leagues"
down_revision: Union[str, None] = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Mark test matches so the public matches list can hide them.
    op.add_column(
        "matches",
        sa.Column("is_test", sa.Boolean, nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_matches_is_test", "matches", ["is_test"])

    # Backfill: any prior test data (Test Stadium venue, or T-/H-/A-prefixed
    # team names) is flagged so the polished UI shows only real WC fixtures.
    op.execute(
        """
        UPDATE matches
           SET is_test = true
         WHERE venue = 'Test Stadium'
            OR home_team_id IN (
                 SELECT id FROM teams
                  WHERE name LIKE 'T-%' OR name LIKE 'H-%' OR name LIKE 'A-%'
                     OR name LIKE 'Brazil-Test%' OR name LIKE 'France-Test%'
               )
            OR away_team_id IN (
                 SELECT id FROM teams
                  WHERE name LIKE 'T-%' OR name LIKE 'H-%' OR name LIKE 'A-%'
                     OR name LIKE 'Brazil-Test%' OR name LIKE 'France-Test%'
               )
        """
    )

    # 2. Friend leagues (user-created teams).
    op.create_table(
        "user_teams",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("slug", sa.String(40), nullable=False),
        sa.Column("invite_code", sa.String(12), nullable=False),
        sa.Column("owner_user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("max_members", sa.Integer, nullable=False, server_default="50"),
        sa.Column("description", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("slug", name="uq_user_teams_slug"),
        sa.UniqueConstraint("invite_code", name="uq_user_teams_invite"),
    )
    op.create_index("ix_user_teams_owner", "user_teams", ["owner_user_id"])

    op.create_table(
        "user_team_members",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_team_id", sa.BigInteger, sa.ForeignKey("user_teams.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(16), nullable=False, server_default="member"),  # owner / member
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_team_id", "user_id", name="uq_team_member_pair"),
    )
    op.create_index("ix_team_members_user", "user_team_members", ["user_id"])


def downgrade() -> None:
    op.drop_table("user_team_members")
    op.drop_table("user_teams")
    op.drop_index("ix_matches_is_test", table_name="matches")
    op.drop_column("matches", "is_test")
