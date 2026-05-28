"""
Share-card endpoints.

  POST /share/prediction/{match_id}   -> generate + store + record share event
  POST /share/level-up                -> generate level-up card for current user
  POST /share/streak                  -> generate streak card for current user
  GET  /share-cards/{filename}        -> serve a local card (dev only)

The frontend then hands the returned `url` to navigator.share() / a link.
"""
from __future__ import annotations

import hashlib
import time

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import Match, Prediction, ShareEvent, User, XpLevel
from app.share_cards import (
    LOCAL_DIR,
    render_level_up_card,
    render_prediction_card,
    render_streak_card,
    store_card,
)

router = APIRouter(tags=["share"])


class ShareIn(BaseModel):
    platform: str = Field(default="copy", pattern="^(whatsapp|twitter|instagram|copy|other)$")


async def _record(db: AsyncSession, user_id: int, share_type: str, ref_id: int | None, platform: str):
    db.add(ShareEvent(user_id=user_id, share_type=share_type, ref_id=ref_id, platform=platform))
    await db.commit()


@router.post("/share/prediction/{match_id}")
async def share_prediction(
    match_id: int,
    body: ShareIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    m = await db.scalar(select(Match).where(Match.id == match_id))
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")

    pred = await db.scalar(
        select(Prediction).where(Prediction.user_id == user.id, Prediction.match_id == match_id)
    )
    if not pred:
        raise HTTPException(status_code=404, detail="You have not predicted this match")

    png = render_prediction_card(
        user_name=user.display_name,
        user_level=user.level,
        home_team=m.home_team.name,
        away_team=m.away_team.name,
        home_score=pred.predicted_home_score,
        away_score=pred.predicted_away_score,
        confidence_pct=pred.confidence_pct,
    )
    # Stable-ish filename: user + match + score (so updates regenerate)
    h = hashlib.md5(
        f"{user.id}-{match_id}-{pred.predicted_home_score}-{pred.predicted_away_score}".encode()
    ).hexdigest()[:12]
    fname = f"pred-{h}.png"
    url = store_card(fname, png)
    await _record(db, user.id, "prediction", pred.id, body.platform)
    return {"url": url, "filename": fname}


@router.post("/share/level-up")
async def share_level_up(
    body: ShareIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    title = (
        await db.scalar(
            select(XpLevel.title).where(XpLevel.level == user.level).order_by(XpLevel.level.desc())
        )
        or "Rookie"
    )
    png = render_level_up_card(user.display_name, user.level, title, user.total_points)
    fname = f"lvl-{user.id}-l{user.level}.png"
    url = store_card(fname, png)
    await _record(db, user.id, "level_up", user.level, body.platform)
    return {"url": url, "filename": fname}


@router.post("/share/streak")
async def share_streak(
    body: ShareIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.current_streak <= 0:
        raise HTTPException(status_code=400, detail="No streak to share")
    png = render_streak_card(user.display_name, user.current_streak)
    fname = f"streak-{user.id}-{user.current_streak}-{int(time.time())}.png"
    url = store_card(fname, png)
    await _record(db, user.id, "streak", user.current_streak, body.platform)
    return {"url": url, "filename": fname}


@router.get("/share-cards/{filename}")
async def serve_local_card(filename: str):
    """Dev-only: when R2 isn't configured, serve cards from local disk."""
    # Path-traversal guard
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    fpath = LOCAL_DIR / filename
    if not fpath.exists():
        raise HTTPException(status_code=404, detail="Card not found")
    return FileResponse(fpath, media_type="image/png")
