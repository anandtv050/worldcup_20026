"""initial schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-05-28

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=True),
        sa.Column("google_sub", sa.String(64), nullable=True),
        sa.Column("display_name", sa.String(60), nullable=False),
        sa.Column("avatar_url", sa.String(500), nullable=True),
        sa.Column("country", sa.String(2), nullable=True),
        sa.Column("tz", sa.String(64), nullable=False, server_default="UTC"),
        sa.Column("total_points", sa.Integer, nullable=False, server_default="0"),
        sa.Column("xp", sa.Integer, nullable=False, server_default="0"),
        sa.Column("level", sa.Integer, nullable=False, server_default="1"),
        sa.Column("current_streak", sa.Integer, nullable=False, server_default="0"),
        sa.Column("best_streak", sa.Integer, nullable=False, server_default="0"),
        sa.Column("whatsapp_phone", sa.String(20), nullable=True),
        sa.Column("whatsapp_optin", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("email"),
        sa.UniqueConstraint("google_sub"),
    )
    op.create_index("ix_users_email", "users", ["email"])
    op.create_index("ix_users_google_sub", "users", ["google_sub"])
    op.create_index("ix_users_country", "users", ["country"])
    op.create_index("ix_users_total_points", "users", ["total_points"])

    op.create_table(
        "teams",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("code", sa.String(3), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("flag_url", sa.String(500), nullable=True),
        sa.Column("group_code", sa.String(1), nullable=True),
        sa.UniqueConstraint("code"),
    )

    op.create_table(
        "matches",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("fifa_match_id", sa.String(40), nullable=True),
        sa.Column("home_team_id", sa.Integer, sa.ForeignKey("teams.id"), nullable=False),
        sa.Column("away_team_id", sa.Integer, sa.ForeignKey("teams.id"), nullable=False),
        sa.Column("venue", sa.String(120), nullable=True),
        sa.Column("kickoff_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="scheduled"),
        sa.Column("home_score", sa.Integer, nullable=True),
        sa.Column("away_score", sa.Integer, nullable=True),
        sa.Column("stage", sa.String(16), nullable=False, server_default="group"),
        sa.Column("points_computed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("fifa_match_id"),
    )
    op.create_index("ix_matches_kickoff_utc", "matches", ["kickoff_utc"])
    op.create_index("ix_matches_kickoff_status", "matches", ["kickoff_utc", "status"])

    op.create_table(
        "predictions",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("match_id", sa.BigInteger, sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("predicted_home_score", sa.Integer, nullable=False),
        sa.Column("predicted_away_score", sa.Integer, nullable=False),
        sa.Column("predicted_winner_team_id", sa.Integer, sa.ForeignKey("teams.id"), nullable=True),
        sa.Column("confidence_pct", sa.Integer, nullable=False, server_default="50"),
        sa.Column("points_awarded", sa.Integer, nullable=True),
        sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "match_id", name="uq_predictions_user_match"),
    )
    op.create_index("ix_predictions_match", "predictions", ["match_id"])

    op.create_table(
        "hot_takes",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("match_id", sa.BigInteger, sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("prompt_text", sa.String(200), nullable=False),
        sa.Column("resolution_type", sa.String(20), nullable=False, server_default="yes_no"),
        sa.Column("options_json", postgresql.JSONB, nullable=True),
        sa.Column("opens_at_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closes_at_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_value", sa.String(40), nullable=True),
        sa.Column("points_if_correct", sa.Integer, nullable=False, server_default="10"),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_hot_takes_match_id", "hot_takes", ["match_id"])

    op.create_table(
        "hot_take_picks",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("hot_take_id", sa.BigInteger, sa.ForeignKey("hot_takes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_answer", sa.String(40), nullable=False),
        sa.Column("points_awarded", sa.Integer, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "hot_take_id", name="uq_hottake_pick_user_take"),
    )

    op.create_table(
        "points_ledger",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("delta", sa.Integer, nullable=False),
        sa.Column("reason", sa.String(40), nullable=False),
        sa.Column("ref_table", sa.String(40), nullable=True),
        sa.Column("ref_id", sa.BigInteger, nullable=True),
        sa.Column("note", sa.String(200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "reason", "ref_table", "ref_id", name="uq_ledger_idempotency"),
    )
    op.create_index("ix_ledger_user_created", "points_ledger", ["user_id", "created_at"])

    op.create_table(
        "xp_levels",
        sa.Column("level", sa.Integer, primary_key=True),
        sa.Column("xp_required", sa.Integer, nullable=False),
        sa.Column("title", sa.String(40), nullable=False),
    )
    # Seed level table
    op.execute(
        "INSERT INTO xp_levels (level, xp_required, title) VALUES "
        "(1, 0, 'Rookie'),"
        "(2, 50, 'Fan'),"
        "(3, 150, 'Pundit'),"
        "(4, 300, 'Analyst'),"
        "(5, 500, 'Tactician'),"
        "(6, 800, 'Sharp'),"
        "(7, 1200, 'Sage'),"
        "(8, 1800, 'Legend'),"
        "(9, 2500, 'Maestro'),"
        "(10, 4000, 'World Cup Guru')"
    )

    op.create_table(
        "reward_tiers",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("description", sa.Text, nullable=True),
        sa.Column("points_required", sa.Integer, nullable=False),
        sa.Column("image_url", sa.String(500), nullable=True),
        sa.Column("stock", sa.Integer, nullable=False, server_default="0"),
        sa.Column("type", sa.String(20), nullable=False, server_default="voucher"),
        sa.Column("active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "redemptions",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reward_tier_id", sa.Integer, sa.ForeignKey("reward_tiers.id"), nullable=False),
        sa.Column("points_spent", sa.Integer, nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("shipping_json", postgresql.JSONB, nullable=True),
        sa.Column("admin_notes", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "sponsors",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("logo_url", sa.String(500), nullable=True),
        sa.Column("banner_url", sa.String(500), nullable=True),
        sa.Column("target_url", sa.String(500), nullable=False),
        sa.Column("slot", sa.String(20), nullable=False, server_default="home"),
        sa.Column("active_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("active_to", sa.DateTime(timezone=True), nullable=True),
        sa.Column("active", sa.Boolean, nullable=False, server_default=sa.true()),
    )

    op.create_table(
        "affiliate_products",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("sponsor_id", sa.Integer, sa.ForeignKey("sponsors.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("image_url", sa.String(500), nullable=True),
        sa.Column("price", sa.String(40), nullable=True),
        sa.Column("affiliate_url", sa.String(1000), nullable=False),
        sa.Column("commission_pct", sa.Integer, nullable=False, server_default="0"),
        sa.Column("active", sa.Boolean, nullable=False, server_default=sa.true()),
    )

    op.create_table(
        "click_logs",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("affiliate_product_id", sa.Integer, sa.ForeignKey("affiliate_products.id"), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=True),
        sa.Column("user_agent", sa.String(300), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_clicks_product_created", "click_logs", ["affiliate_product_id", "created_at"])

    op.create_table(
        "share_events",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("user_id", sa.BigInteger, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("share_type", sa.String(20), nullable=False),
        sa.Column("ref_id", sa.BigInteger, nullable=True),
        sa.Column("platform", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    for t in [
        "share_events",
        "click_logs",
        "affiliate_products",
        "sponsors",
        "redemptions",
        "reward_tiers",
        "xp_levels",
        "points_ledger",
        "hot_take_picks",
        "hot_takes",
        "predictions",
        "matches",
        "teams",
        "users",
    ]:
        op.drop_table(t)
