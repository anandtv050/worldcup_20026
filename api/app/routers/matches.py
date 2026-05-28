from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Match
from app.schemas import MatchOut

router = APIRouter(prefix="/matches", tags=["matches"])


@router.get("", response_model=list[MatchOut])
async def list_matches(
    db: AsyncSession = Depends(get_db),
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, le=200),
) -> list[Match]:
    stmt = select(Match).order_by(Match.kickoff_utc.asc()).limit(limit)
    if status_filter:
        stmt = stmt.where(Match.status == status_filter)
    result = await db.scalars(stmt)
    return list(result.all())


@router.get("/upcoming", response_model=list[MatchOut])
async def upcoming(db: AsyncSession = Depends(get_db), hours: int = 48) -> list[Match]:
    now = datetime.now(timezone.utc)
    until = now + timedelta(hours=hours)
    stmt = (
        select(Match)
        .where(Match.kickoff_utc >= now, Match.kickoff_utc <= until)
        .order_by(Match.kickoff_utc.asc())
    )
    result = await db.scalars(stmt)
    return list(result.all())


@router.get("/{match_id}", response_model=MatchOut)
async def get_match(match_id: int, db: AsyncSession = Depends(get_db)) -> Match:
    match = await db.scalar(select(Match).where(Match.id == match_id))
    if not match:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Match not found")
    return match
