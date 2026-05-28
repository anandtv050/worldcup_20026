from fastapi import APIRouter, Depends
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import PointsLedger, User

router = APIRouter(prefix="/profile", tags=["profile"])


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
