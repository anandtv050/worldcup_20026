import logging

from fastapi import APIRouter, Depends, Query
from redis import exceptions as redis_exc
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_optional_user
from app.models import User
from app.redis_client import get_redis
from app.schemas import LeaderboardEntry, LeaderboardOut

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])
log = logging.getLogger(__name__)


async def _hydrate(db: AsyncSession, user_ids: list[int]) -> dict[int, User]:
    if not user_ids:
        return {}
    rows = await db.scalars(select(User).where(User.id.in_(user_ids)))
    return {u.id: u for u in rows.all()}


async def _from_postgres(
    db: AsyncSession,
    me: User | None,
    limit: int,
    country: str | None,
    scope: str,
) -> LeaderboardOut:
    """Fallback when Redis isn't available. Postgres is the source of truth
    anyway — Redis is just a fast read cache."""
    stmt = (
        select(User)
        .where(User.total_points > 0)
        .order_by(desc(User.total_points), User.id)
        .limit(limit)
    )
    if country:
        stmt = stmt.where(User.country == country)
    users = list((await db.scalars(stmt)).all())

    entries = [
        LeaderboardEntry(
            rank=i + 1,
            user_id=u.id,
            display_name=u.display_name,
            avatar_url=u.avatar_url,
            country=u.country,
            total_points=u.total_points,
            level=u.level,
        )
        for i, u in enumerate(users)
    ]

    your_rank: int | None = None
    if me:
        rank_stmt = (
            select(User.id)
            .where(User.total_points > me.total_points)
        )
        if country:
            rank_stmt = rank_stmt.where(User.country == country)
        ahead = len(list((await db.scalars(rank_stmt)).all()))
        if me.total_points > 0 and (country is None or me.country == country):
            your_rank = ahead + 1

    return LeaderboardOut(
        scope=scope,
        entries=entries,
        your_rank=your_rank,
        your_points=me.total_points if me else None,
    )


@router.get("", response_model=LeaderboardOut)
async def overall(
    db: AsyncSession = Depends(get_db),
    me: User | None = Depends(get_optional_user),
    limit: int = Query(default=100, le=500),
):
    try:
        r = await get_redis()
        raw = await r.zrevrange("leaderboard:overall", 0, limit - 1, withscores=True)
    except (redis_exc.RedisError, OSError, ConnectionError) as e:
        log.warning("Redis unavailable, falling back to Postgres leaderboard: %s", e)
        return await _from_postgres(db, me, limit, country=None, scope="global")

    if not raw:
        # Redis empty (cold cache) — show Postgres data so the page isn't empty
        return await _from_postgres(db, me, limit, country=None, scope="global")

    user_ids = [int(uid) for uid, _ in raw]
    users = await _hydrate(db, user_ids)
    entries: list[LeaderboardEntry] = []
    for rank, (uid_str, score) in enumerate(raw, start=1):
        u = users.get(int(uid_str))
        if not u:
            continue
        entries.append(LeaderboardEntry(
            rank=rank, user_id=u.id, display_name=u.display_name,
            avatar_url=u.avatar_url, country=u.country,
            total_points=int(score), level=u.level,
        ))

    your_rank = None
    if me:
        rank0 = await r.zrevrank("leaderboard:overall", str(me.id))
        your_rank = (rank0 + 1) if rank0 is not None else None
    return LeaderboardOut(scope="global", entries=entries, your_rank=your_rank, your_points=me.total_points if me else None)


@router.get("/country/{country_code}", response_model=LeaderboardOut)
async def by_country(
    country_code: str,
    db: AsyncSession = Depends(get_db),
    me: User | None = Depends(get_optional_user),
    limit: int = Query(default=100, le=500),
):
    country_code = country_code.upper()
    key = f"leaderboard:country:{country_code}"
    scope = f"country:{country_code}"

    try:
        r = await get_redis()
        raw = await r.zrevrange(key, 0, limit - 1, withscores=True)
    except (redis_exc.RedisError, OSError, ConnectionError) as e:
        log.warning("Redis unavailable, falling back to Postgres country leaderboard: %s", e)
        return await _from_postgres(db, me, limit, country=country_code, scope=scope)

    if not raw:
        return await _from_postgres(db, me, limit, country=country_code, scope=scope)

    user_ids = [int(uid) for uid, _ in raw]
    users = await _hydrate(db, user_ids)
    entries: list[LeaderboardEntry] = [
        LeaderboardEntry(
            rank=i, user_id=u.id, display_name=u.display_name,
            avatar_url=u.avatar_url, country=u.country,
            total_points=int(score), level=u.level,
        )
        for i, (uid_str, score) in enumerate(raw, start=1)
        if (u := users.get(int(uid_str)))
    ]
    your_rank = None
    if me:
        rank0 = await r.zrevrank(key, str(me.id))
        your_rank = (rank0 + 1) if rank0 is not None else None
    return LeaderboardOut(scope=scope, entries=entries, your_rank=your_rank, your_points=me.total_points if me else None)
