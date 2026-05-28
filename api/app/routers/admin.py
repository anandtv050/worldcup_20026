"""
Admin endpoints. Authorization is by a single shared ADMIN_TOKEN env var sent in
the `X-Admin-Token` header. For launch we keep it simple — Phase 2 swaps to
proper RBAC + 2FA on a separate admin.* subdomain (see plan).
"""
import os
from datetime import datetime

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.models import (
    AffiliateProduct,
    HotTake,
    Match,
    RewardTier,
    Sponsor,
    Team,
)

router = APIRouter(prefix="/admin", tags=["admin"])


async def require_admin(x_admin_token: str | None = Header(default=None)) -> None:
    token = get_settings().ADMIN_TOKEN
    if not token:
        raise HTTPException(status_code=503, detail="Admin not configured (set ADMIN_TOKEN env var)")
    if x_admin_token != token:
        raise HTTPException(status_code=401, detail="Invalid admin token")


# ===== Teams =====
class TeamIn(BaseModel):
    code: str = Field(min_length=2, max_length=3)
    name: str = Field(min_length=2, max_length=80)
    flag_url: str | None = None
    group_code: str | None = Field(default=None, max_length=1)


@router.post("/teams", dependencies=[Depends(require_admin)])
async def create_team(data: TeamIn, db: AsyncSession = Depends(get_db)):
    team = Team(**data.model_dump())
    db.add(team)
    await db.commit()
    await db.refresh(team)
    return {"id": team.id}


# ===== Matches =====
class MatchIn(BaseModel):
    fifa_match_id: str | None = None
    home_team_id: int
    away_team_id: int
    venue: str | None = None
    kickoff_utc: datetime
    stage: str = "group"


class ScoreIn(BaseModel):
    home_score: int = Field(ge=0, le=20)
    away_score: int = Field(ge=0, le=20)


@router.post("/matches", dependencies=[Depends(require_admin)])
async def create_match(data: MatchIn, db: AsyncSession = Depends(get_db)):
    m = Match(**data.model_dump())
    db.add(m)
    await db.commit()
    await db.refresh(m)
    return {"id": m.id}


@router.post("/matches/{match_id}/score", dependencies=[Depends(require_admin)])
async def submit_score(match_id: int, data: ScoreIn, db: AsyncSession = Depends(get_db)):
    m = await db.scalar(select(Match).where(Match.id == match_id))
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")
    m.home_score = data.home_score
    m.away_score = data.away_score
    m.status = "final"  # worker will pick this up & compute points
    await db.commit()
    # Trigger Celery task. Worker import done lazily to keep API independent.
    try:
        from celery import Celery
        broker = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
        celery = Celery("wc2026", broker=broker)
        celery.send_task("tasks.compute_points_for_match", args=[match_id])
    except Exception as e:
        return {"ok": True, "score_saved": True, "task_enqueued": False, "error": str(e)}
    return {"ok": True, "score_saved": True, "task_enqueued": True}


# ===== Hot takes =====
class HotTakeIn(BaseModel):
    match_id: int
    prompt_text: str = Field(min_length=4, max_length=200)
    resolution_type: str = "yes_no"
    opens_at_utc: datetime
    closes_at_utc: datetime
    points_if_correct: int = Field(default=10, ge=1, le=100)


@router.post("/hot-takes", dependencies=[Depends(require_admin)])
async def create_hot_take(data: HotTakeIn, db: AsyncSession = Depends(get_db)):
    ht = HotTake(**data.model_dump())
    db.add(ht)
    await db.commit()
    await db.refresh(ht)
    return {"id": ht.id}


class HotTakeResolveIn(BaseModel):
    resolved_value: str = Field(min_length=1, max_length=40)


@router.post("/hot-takes/{hot_take_id}/resolve", dependencies=[Depends(require_admin)])
async def resolve_hot_take(hot_take_id: int, data: HotTakeResolveIn):
    try:
        from celery import Celery
        broker = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
        celery = Celery("wc2026", broker=broker)
        celery.send_task("tasks.resolve_hot_take", args=[hot_take_id, data.resolved_value])
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Worker enqueue failed: {e}")
    return {"ok": True, "task_enqueued": True}


# ===== Rewards =====
class RewardTierIn(BaseModel):
    name: str
    description: str | None = None
    points_required: int = Field(ge=1)
    image_url: str | None = None
    stock: int = Field(default=0, ge=0)
    type: str = "voucher"


@router.post("/reward-tiers", dependencies=[Depends(require_admin)])
async def create_reward_tier(data: RewardTierIn, db: AsyncSession = Depends(get_db)):
    rt = RewardTier(**data.model_dump())
    db.add(rt)
    await db.commit()
    await db.refresh(rt)
    return {"id": rt.id}


# ===== Sponsors / affiliate =====
class SponsorIn(BaseModel):
    name: str
    logo_url: str | None = None
    banner_url: str | None = None
    target_url: str
    slot: str = "home"
    active_from: datetime | None = None
    active_to: datetime | None = None


@router.post("/sponsors", dependencies=[Depends(require_admin)])
async def create_sponsor(data: SponsorIn, db: AsyncSession = Depends(get_db)):
    s = Sponsor(**data.model_dump())
    db.add(s)
    await db.commit()
    await db.refresh(s)
    return {"id": s.id}


class AffiliateProductIn(BaseModel):
    sponsor_id: int | None = None
    title: str
    image_url: str | None = None
    price: str | None = None
    affiliate_url: str
    commission_pct: int = Field(default=0, ge=0, le=100)


@router.post("/affiliate-products", dependencies=[Depends(require_admin)])
async def create_affiliate_product(data: AffiliateProductIn, db: AsyncSession = Depends(get_db)):
    p = AffiliateProduct(**data.model_dump())
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return {"id": p.id}
