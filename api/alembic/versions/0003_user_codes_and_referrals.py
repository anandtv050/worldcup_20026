"""user_code (unique short id) + referred_by

Revision ID: 0003_codes
Revises: 0002_leagues
Create Date: 2026-05-28

Adds a Free-Fire-style unique short code to every user so they can be
searched/added by code, and tracks referrals so signups via someone's
code can reward both parties.
"""
from typing import Sequence, Union

import secrets

from alembic import op
import sqlalchemy as sa

revision: str = "0003_codes"
down_revision: Union[str, None] = "0002_leagues"
branch_labels = None
depends_on = None

# 32-char base alphabet that avoids confusing characters (0, O, 1, I, L)
_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_CODE_LEN = 8


def _gen_code() -> str:
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(_CODE_LEN))


def upgrade() -> None:
    # 1. Add columns (nullable first so existing rows are valid).
    op.add_column("users", sa.Column("user_code", sa.String(12), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "referred_by",
            sa.BigInteger,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )

    # 2. Backfill: generate a unique code for every existing user.
    connection = op.get_bind()
    rows = connection.execute(sa.text("SELECT id FROM users ORDER BY id")).all()
    used: set[str] = set()
    for row in rows:
        while True:
            code = _gen_code()
            if code in used:
                continue
            existing = connection.execute(
                sa.text("SELECT 1 FROM users WHERE user_code = :c"), {"c": code}
            ).first()
            if existing:
                continue
            used.add(code)
            break
        connection.execute(
            sa.text("UPDATE users SET user_code = :c WHERE id = :id"),
            {"c": code, "id": row.id},
        )

    # 3. Lock the column down: NOT NULL + UNIQUE + indexed.
    op.alter_column("users", "user_code", nullable=False)
    op.create_unique_constraint("uq_users_user_code", "users", ["user_code"])
    op.create_index("ix_users_user_code", "users", ["user_code"])
    op.create_index("ix_users_referred_by", "users", ["referred_by"])


def downgrade() -> None:
    op.drop_index("ix_users_referred_by", table_name="users")
    op.drop_index("ix_users_user_code", table_name="users")
    op.drop_constraint("uq_users_user_code", "users", type_="unique")
    op.drop_column("users", "referred_by")
    op.drop_column("users", "user_code")
