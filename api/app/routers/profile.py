from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import PointsLedger, User
from app.schemas import UserOut

router = APIRouter(prefix="/profile", tags=["profile"])


class ProfileUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=60)
    country: str | None = Field(default=None, min_length=2, max_length=2)
    tz: str | None = Field(default=None, max_length=64)
    whatsapp_phone: str | None = Field(default=None, max_length=20)
    whatsapp_optin: bool | None = None
    avatar_url: str | None = Field(default=None, max_length=500)


@router.patch("", response_model=UserOut)
async def update_profile(
    data: ProfileUpdateIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> User:
    payload = data.model_dump(exclude_unset=True)
    if "country" in payload and payload["country"]:
        payload["country"] = payload["country"].upper()
    for field, value in payload.items():
        setattr(user, field, value)
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/points-history")
async def points_history(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
    limit: int = 50,
) -> list[dict]:
    stmt = (
        select(PointsLedger)
        .where(PointsLedger.user_id == user.id)
        .order_by(desc(PointsLedger.created_at))
        .limit(limit)
    )
    rows = list((await db.scalars(stmt)).all())
    return [
        {
            "id": r.id,
            "delta": r.delta,
            "reason": r.reason,
            "ref_table": r.ref_table,
            "ref_id": r.ref_id,
            "note": r.note,
            "created_at": r.created_at,
        }
        for r in rows
    ]
