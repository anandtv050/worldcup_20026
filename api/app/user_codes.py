"""Generate unique 8-char user codes (Free-Fire style)."""
from __future__ import annotations

import secrets

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User

# 32-char base alphabet avoiding 0, O, 1, I, L to prevent visual confusion.
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_CODE_LEN = 8

REFERRAL_BONUS = 50  # points awarded to BOTH referrer and new user


def _gen() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(_CODE_LEN))


async def allocate_user_code(db: AsyncSession, attempts: int = 30) -> str:
    """Generate a code that doesn't collide with any existing user."""
    for _ in range(attempts):
        code = _gen()
        exists = await db.scalar(select(User.id).where(User.user_code == code))
        if not exists:
            return code
    raise RuntimeError("Could not allocate unique user code")


def normalize_code(raw: str | None) -> str | None:
    """Trim + uppercase a user-supplied code. Returns None for empty/invalid."""
    if not raw:
        return None
    cleaned = raw.strip().upper().replace(" ", "").replace("-", "")
    if len(cleaned) < 4 or len(cleaned) > 12:
        return None
    return cleaned
