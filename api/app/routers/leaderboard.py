from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_optional_user
from app.models import User
from app.redis_client import get_redis
from app.schemas import LeaderboardEntry, LeaderboardOut

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


async def _hydrate(db: AsyncSession, user_ids: list[int]) -> dict[int, User]:
    if not user_ids:
        return {}
    rows = await db.scalars(select(User).where(User.id.in_(user_ids)))
    return {u.id: u for u in rows.all()}


@router.get("", response_model=LeaderboardOut)
async def overall(
    db: AsyncSession = Depends(get_db),
    me: User | None = Depends(get_optional_user),
    limit: int = Query(default=100, le=500),
):
    r = await get_redis()
    raw = await r.zrevrange("leaderboard:overall", 0, limit - 1, withscores=True)
    user_ids = [int(uid) for uid, _ in raw]
    users = await _hydrate(db, user_ids)

    entries: list[LeaderboardEntry] = []
    for rank, (uid_str, score) in enumerate(raw, start=1):
        uid = int(uid_str)
        u = users.get(uid)
        if not u:
            continue
        entries.append(
            LeaderboardEntry(
                rank=rank,
                user_id=u.id,
                display_name=u.display_name,
                avatar_url=u.avatar_url,
                country=u.country,
                total_points=int(score),
                level=u.level,
            )
        )

    your_rank = None
    your_points = None
    if me:
        rank0 = await r.zrevrank("leaderboard:overall", str(me.id))
        your_rank = (rank0 + 1) if rank0 is not None else None
        your_points = me.total_points

    return LeaderboardOut(scope="global", entries=entries, your_rank=your_rank, your_points=your_points)


@router.get("/country/{country_code}", response_model=LeaderboardOut)
async def by_country(
    country_code: str,
    db: AsyncSession = Depends(get_db),
    me: User | None = Depends(get_optional_user),
    limit: int = Query(default=100, le=500),
):
    country_code = country_code.upper()
    key = f"leaderboard:country:{country_code}"
    r = await get_redis()
    raw = await r.zrevrange(key, 0, limit - 1, withscores=True)
    user_ids = [int(uid) for uid, _ in raw]
    users = await _hydrate(db, user_ids)
    entries: list[LeaderboardEntry] = [
        LeaderboardEntry(
            rank=i,
            user_id=u.id,
            display_name=u.display_name,
            avatar_url=u.avatar_url,
            country=u.country,
            total_points=int(score),
            level=u.level,
        )
        for i, (uid_str, score) in enumerate(raw, start=1)
        if (u := users.get(int(uid_str)))
    ]
    your_rank = None
    if me:
        rank0 = await r.zrevrank(key, str(me.id))
        your_rank = (rank0 + 1) if rank0 is not None else None
    return LeaderboardOut(
        scope=f"country:{country_code}",
        entries=entries,
        your_rank=your_rank,
        your_points=me.total_points if me else None,
    )
