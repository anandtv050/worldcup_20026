"""
User search + lookup by user_code (Free-Fire style add-friend).

Endpoints:
  GET /users/search?q=...        — fuzzy: matches user_code exact OR display_name/email substring
  GET /users/by-code/{code}      — exact lookup by user code (the canonical add-friend path)

Privacy: only safe fields are returned (id, user_code, display_name, country, level,
avatar_url). Email and contact info are never exposed.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.user_codes import normalize_code

router = APIRouter(prefix="/users", tags=["users"])


class UserCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_code: str
    display_name: str
    country: str | None
    level: int
    avatar_url: str | None


@router.get("/search", response_model=list[UserCardOut])
async def search_users(
    q: str = Query(min_length=2, max_length=40),
    db: AsyncSession = Depends(get_db),
    me: User = Depends(get_current_user),
) -> list[User]:
    """Search by user_code (exact, uppercase) OR display_name/email (fuzzy)."""
    needle = q.strip()
    upper = needle.upper()
    fuzzy = f"%{needle}%"
    stmt = (
        select(User)
        .where(
            User.id != me.id,
            or_(
                User.user_code == upper,
                User.display_name.ilike(fuzzy),
                User.email.ilike(fuzzy),
            ),
        )
        .order_by(
            # Exact code match always first, then name
            (User.user_code == upper).desc(),
            User.display_name.asc(),
        )
        .limit(20)
    )
    return list((await db.scalars(stmt)).all())


@router.get("/by-code/{code}", response_model=UserCardOut)
async def get_user_by_code(
    code: str,
    db: AsyncSession = Depends(get_db),
    me: User = Depends(get_current_user),
) -> User:
    normalized = normalize_code(code)
    if not normalized:
        raise HTTPException(status_code=400, detail="Invalid code format")
    user = await db.scalar(select(User).where(User.user_code == normalized))
    if not user or user.id == me.id:
        raise HTTPException(status_code=404, detail="No user with that code")
    return user
