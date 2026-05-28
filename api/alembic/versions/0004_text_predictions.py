"""free-text predictions

Revision ID: 0004_text
Revises: 0003_codes
Create Date: 2026-05-28

Predictions are now free-form text the user types. We still try to auto-
extract a score from the text (for points compute), so the existing
predicted_home_score / predicted_away_score columns stay but become nullable.
"""
from typing import Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_text"
down_revision: Union[str, None] = "0003_codes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("predictions", sa.Column("prediction_text", sa.String(280), nullable=True))
    op.alter_column("predictions", "predicted_home_score", nullable=True)
    op.alter_column("predictions", "predicted_away_score", nullable=True)


def downgrade() -> None:
    # Best-effort: set 0 for any null scores before re-enforcing NOT NULL
    op.execute("UPDATE predictions SET predicted_home_score = 0 WHERE predicted_home_score IS NULL")
    op.execute("UPDATE predictions SET predicted_away_score = 0 WHERE predicted_away_score IS NULL")
    op.alter_column("predictions", "predicted_home_score", nullable=False)
    op.alter_column("predictions", "predicted_away_score", nullable=False)
    op.drop_column("predictions", "prediction_text")
