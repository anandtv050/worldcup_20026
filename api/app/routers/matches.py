from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Match
from app.schemas import MatchOut

router = APIRouter(prefix="/matches", tags=["matches"])


def _utc_day_bounds(tz_offset_minutes: int = 0) -> tuple[datetime, datetime]:
    """Return (start_utc, end_utc) for the user's 'today' window.

    A user in IST (+330) sees a different 'today' than a user in PT (-480) at
    the same wall-clock moment. We let the client pass its UTC offset so the
    same endpoint serves all timezones.
    """
    now = datetime.now(timezone.utc)
    user_now = now + timedelta(minutes=tz_offset_minutes)
    start_local = user_now.replace(hour=0, minute=0, second=0, microsecond=0)
    end_local = start_local + timedelta(days=1)
    start_utc = start_local - timedelta(minutes=tz_offset_minutes)
    end_utc = end_local - timedelta(minutes=tz_offset_minutes)
    return start_utc, end_utc


@router.get("/today", response_model=list[MatchOut])
async def today_matches(
    db: AsyncSession = Depends(get_db),
    tz_offset: int = Query(default=0, description="Client UTC offset in minutes"),
) -> list[Match]:
    """Matches kicking off in the user's local 'today'. The only list a normal
    user sees by default on the home page."""
    start, end = _utc_day_bounds(tz_offset)
    stmt = (
        select(Match)
        .where(
            Match.is_test.is_(False),
            Match.kickoff_utc >= start,
            Match.kickoff_utc < end,
        )
        .order_by(Match.kickoff_utc.asc())
    )
    return list((await db.scalars(stmt)).all())


@router.get("/upcoming", response_model=list[MatchOut])
async def upcoming(db: AsyncSession = Depends(get_db), hours: int = 168) -> list[Match]:
    """Future matches (next N hours, default 7 days). Excludes test data."""
    now = datetime.now(timezone.utc)
    until = now + timedelta(hours=hours)
    stmt = (
        select(Match)
        .where(
            Match.is_test.is_(False),
            Match.kickoff_utc > now,
            Match.kickoff_utc <= until,
        )
        .order_by(Match.kickoff_utc.asc())
    )
    return list((await db.scalars(stmt)).all())


@router.get("", response_model=list[MatchOut])
async def list_matches(
    db: AsyncSession = Depends(get_db),
    status_filter: str | None = Query(default=None, alias="status"),
    include_test: bool = False,
    limit: int = Query(default=50, le=200),
) -> list[Match]:
    stmt = select(Match).order_by(Match.kickoff_utc.asc()).limit(limit)
    if not include_test:
        stmt = stmt.where(Match.is_test.is_(False))
    if status_filter:
        stmt = stmt.where(Match.status == status_filter)
    result = await db.scalars(stmt)
    return list(result.all())


@router.get("/{match_id}", response_model=MatchOut)
async def get_match(match_id: int, db: AsyncSession = Depends(get_db)) -> Match:
    match = await db.scalar(select(Match).where(Match.id == match_id))
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    return match
