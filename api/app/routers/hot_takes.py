from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user, get_optional_user
from app.models import HotTake, HotTakePick, User
from app.schemas import HotTakeOut, HotTakePickIn, HotTakePickOut

router = APIRouter(prefix="/hot-takes", tags=["hot_takes"])


@router.get("/match/{match_id}", response_model=list[HotTakeOut])
async def list_hot_takes(match_id: int, db: AsyncSession = Depends(get_db)) -> list[HotTake]:
    stmt = select(HotTake).where(HotTake.match_id == match_id).order_by(HotTake.id.asc())
    return list((await db.scalars(stmt)).all())


@router.post("/{hot_take_id}/pick", response_model=HotTakePickOut, status_code=201)
async def submit_pick(
    hot_take_id: int,
    data: HotTakePickIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> HotTakePick:
    take = await db.scalar(select(HotTake).where(HotTake.id == hot_take_id))
    if not take:
        raise HTTPException(status_code=404, detail="Hot take not found")

    now = datetime.now(timezone.utc)
    if now < take.opens_at_utc or now >= take.closes_at_utc:
        raise HTTPException(status_code=403, detail="Hot take is not open for picks")

    existing = await db.scalar(
        select(HotTakePick).where(
            HotTakePick.user_id == user.id, HotTakePick.hot_take_id == hot_take_id
        )
    )
    if existing:
        existing.user_answer = data.user_answer
        await db.commit()
        await db.refresh(existing)
        return existing

    pick = HotTakePick(user_id=user.id, hot_take_id=hot_take_id, user_answer=data.user_answer)
    db.add(pick)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Pick already exists")
    await db.refresh(pick)
    return pick


@router.get("/mine", response_model=list[HotTakePickOut])
async def my_picks(
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)
) -> list[HotTakePick]:
    stmt = (
        select(HotTakePick)
        .where(HotTakePick.user_id == user.id)
        .order_by(HotTakePick.created_at.desc())
    )
    return list((await db.scalars(stmt)).all())


@router.get("/{hot_take_id}/signal")
async def hot_take_signal(
    hot_take_id: int,
    db: AsyncSession = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> dict:
    """Community signal: how many users picked each option, and what the
    current user picked. Drives the "87% disagreed with me" share card hook."""
    take = await db.scalar(select(HotTake).where(HotTake.id == hot_take_id))
    if not take:
        raise HTTPException(status_code=404, detail="Hot take not found")

    rows = (
        await db.execute(
            select(HotTakePick.user_answer, func.count(HotTakePick.id))
            .where(HotTakePick.hot_take_id == hot_take_id)
            .group_by(HotTakePick.user_answer)
        )
    ).all()
    counts = {answer: count for answer, count in rows}
    total = sum(counts.values()) or 1
    percentages = {a: round(c * 100 / total) for a, c in counts.items()}

    your_pick: str | None = None
    if user:
        your_pick = await db.scalar(
            select(HotTakePick.user_answer).where(
                HotTakePick.user_id == user.id, HotTakePick.hot_take_id == hot_take_id
            )
        )

    return {
        "hot_take_id": hot_take_id,
        "total_picks": sum(counts.values()),
        "counts": counts,
        "percentages": percentages,
        "your_pick": your_pick,
        "resolved_value": take.resolved_value,
    }
