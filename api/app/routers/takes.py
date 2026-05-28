"""
User-typed hot takes (free-form predictions / calls on a match).

These are NOT the admin-defined yes/no `hot_takes` table — those still exist
for legacy/admin use. These are simple public statements any user posts on
a match's page, like sports tweets.

Endpoints:
  GET  /takes/match/{match_id}   — list takes on a match (newest first)
  POST /takes/match/{match_id}   — post a take (auth required, predictions
                                    open window same as match prediction)
  DELETE /takes/{take_id}        — author can delete their own take
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.db import get_db
from app.deps import get_current_user
from app.models import Match, MatchTake, User

router = APIRouter(prefix="/takes", tags=["takes"])


class TakeIn(BaseModel):
    body: str = Field(min_length=2, max_length=280)


class TakeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    match_id: int
    body: str
    created_at: datetime
    user_id: int
    user_display_name: str
    user_code: str
    user_country: str | None
    is_mine: bool


@router.get("/match/{match_id}", response_model=list[TakeOut])
async def list_takes(
    match_id: int,
    db: AsyncSession = Depends(get_db),
    me: User = Depends(get_current_user),
    limit: int = 50,
) -> list[TakeOut]:
    U = aliased(User)
    stmt = (
        select(MatchTake, U)
        .join(U, MatchTake.user_id == U.id)
        .where(MatchTake.match_id == match_id)
        .order_by(desc(MatchTake.created_at))
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        TakeOut(
            id=t.id,
            match_id=t.match_id,
            body=t.body,
            created_at=t.created_at,
            user_id=u.id,
            user_display_name=u.display_name,
            user_code=u.user_code,
            user_country=u.country,
            is_mine=(u.id == me.id),
        )
        for t, u in rows
    ]


@router.post("/match/{match_id}", response_model=TakeOut, status_code=201)
async def post_take(
    match_id: int,
    data: TakeIn,
    db: AsyncSession = Depends(get_db),
    me: User = Depends(get_current_user),
) -> TakeOut:
    match = await db.scalar(select(Match).where(Match.id == match_id))
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    now = datetime.now(timezone.utc)
    if match.kickoff_utc <= now:
        raise HTTPException(status_code=403, detail="Match has kicked off — takes are locked")

    take = MatchTake(match_id=match_id, user_id=me.id, body=data.body.strip())
    db.add(take)
    await db.commit()
    await db.refresh(take)
    return TakeOut(
        id=take.id,
        match_id=take.match_id,
        body=take.body,
        created_at=take.created_at,
        user_id=me.id,
        user_display_name=me.display_name,
        user_code=me.user_code,
        user_country=me.country,
        is_mine=True,
    )


@router.delete("/{take_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_take(
    take_id: int,
    db: AsyncSession = Depends(get_db),
    me: User = Depends(get_current_user),
):
    take = await db.scalar(select(MatchTake).where(MatchTake.id == take_id))
    if not take:
        raise HTTPException(status_code=404, detail="Take not found")
    if take.user_id != me.id:
        raise HTTPException(status_code=403, detail="You can only delete your own takes")
    await db.delete(take)
    await db.commit()
