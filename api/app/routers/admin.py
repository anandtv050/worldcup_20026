"""
Admin endpoints. Authorization is by a single shared ADMIN_TOKEN env var sent in
the `X-Admin-Token` header. For launch we keep it simple — Phase 2 swaps to
proper RBAC + 2FA on a separate admin.* subdomain (see plan).
"""
import os
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.models import (
    AffiliateProduct,
    HotTake,
    Match,
    MatchReward,
    Prediction,
    Redemption,
    RewardTier,
    Sponsor,
    SponsorAccount,
    Team,
    User,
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


# ===== LIST endpoints (read-only) =====
@router.get("/teams", dependencies=[Depends(require_admin)])
async def list_teams(db: AsyncSession = Depends(get_db)):
    rows = (await db.scalars(select(Team).order_by(Team.code))).all()
    return [{"id": t.id, "code": t.code, "name": t.name, "group_code": t.group_code, "flag_url": t.flag_url} for t in rows]


@router.get("/matches", dependencies=[Depends(require_admin)])
async def list_admin_matches(db: AsyncSession = Depends(get_db), limit: int = 200):
    rows = (await db.scalars(select(Match).order_by(Match.kickoff_utc).limit(limit))).all()
    return [
        {
            "id": m.id,
            "home_team_id": m.home_team_id,
            "away_team_id": m.away_team_id,
            "kickoff_utc": m.kickoff_utc,
            "status": m.status,
            "home_score": m.home_score,
            "away_score": m.away_score,
            "stage": m.stage,
            "venue": m.venue,
        }
        for m in rows
    ]


@router.get("/hot-takes", dependencies=[Depends(require_admin)])
async def list_admin_hot_takes(db: AsyncSession = Depends(get_db), match_id: int | None = None):
    stmt = select(HotTake).order_by(desc(HotTake.id))
    if match_id is not None:
        stmt = stmt.where(HotTake.match_id == match_id)
    rows = (await db.scalars(stmt)).all()
    return [
        {
            "id": h.id,
            "match_id": h.match_id,
            "prompt_text": h.prompt_text,
            "points_if_correct": h.points_if_correct,
            "opens_at_utc": h.opens_at_utc,
            "closes_at_utc": h.closes_at_utc,
            "resolved_value": h.resolved_value,
            "resolved_at": h.resolved_at,
        }
        for h in rows
    ]


@router.get("/reward-tiers", dependencies=[Depends(require_admin)])
async def list_admin_rewards(db: AsyncSession = Depends(get_db)):
    rows = (await db.scalars(select(RewardTier).order_by(RewardTier.points_required))).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "description": r.description,
            "points_required": r.points_required,
            "stock": r.stock,
            "type": r.type,
            "active": r.active,
            "image_url": r.image_url,
        }
        for r in rows
    ]


@router.get("/sponsors", dependencies=[Depends(require_admin)])
async def list_admin_sponsors(db: AsyncSession = Depends(get_db)):
    rows = (await db.scalars(select(Sponsor).order_by(Sponsor.id.desc()))).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "slot": s.slot,
            "target_url": s.target_url,
            "banner_url": s.banner_url,
            "active": s.active,
            "active_from": s.active_from,
            "active_to": s.active_to,
        }
        for s in rows
    ]


@router.get("/affiliate-products", dependencies=[Depends(require_admin)])
async def list_admin_products(db: AsyncSession = Depends(get_db)):
    rows = (await db.scalars(select(AffiliateProduct).order_by(AffiliateProduct.id.desc()))).all()
    return [
        {
            "id": p.id,
            "title": p.title,
            "sponsor_id": p.sponsor_id,
            "price": p.price,
            "affiliate_url": p.affiliate_url,
            "commission_pct": p.commission_pct,
            "active": p.active,
            "image_url": p.image_url,
        }
        for p in rows
    ]


@router.get("/redemptions", dependencies=[Depends(require_admin)])
async def list_admin_redemptions(db: AsyncSession = Depends(get_db), status: str | None = None, limit: int = 100):
    stmt = select(Redemption).order_by(desc(Redemption.created_at)).limit(limit)
    if status:
        stmt = stmt.where(Redemption.status == status)
    rows = (await db.scalars(stmt)).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "reward_tier_id": r.reward_tier_id,
            "points_spent": r.points_spent,
            "status": r.status,
            "shipping_json": r.shipping_json,
            "admin_notes": r.admin_notes,
            "created_at": r.created_at,
        }
        for r in rows
    ]


class RedemptionUpdateIn(BaseModel):
    status: str = Field(pattern="^(pending|fulfilled|rejected)$")
    admin_notes: str | None = None


@router.post("/redemptions/{redemption_id}/update", dependencies=[Depends(require_admin)])
async def update_redemption(redemption_id: int, data: RedemptionUpdateIn, db: AsyncSession = Depends(get_db)):
    r = await db.scalar(select(Redemption).where(Redemption.id == redemption_id))
    if not r:
        raise HTTPException(status_code=404, detail="Redemption not found")
    r.status = data.status
    if data.admin_notes is not None:
        r.admin_notes = data.admin_notes
    await db.commit()
    return {"ok": True, "id": r.id, "status": r.status}


@router.get("/queue/matches", dependencies=[Depends(require_admin)])
async def queue_matches(db: AsyncSession = Depends(get_db), limit: int = 50):
    """Matches that need scoring: kickoff <= now AND status != 'final'.
    Joined with team names so the admin doesn't need a lookup table."""
    from datetime import datetime, timezone
    from sqlalchemy.orm import aliased
    Home = aliased(Team)
    Away = aliased(Team)
    stmt = (
        select(Match, Home, Away)
        .join(Home, Match.home_team_id == Home.id)
        .join(Away, Match.away_team_id == Away.id)
        .where(
            Match.is_test.is_(False),
            Match.status != "final",
            Match.kickoff_utc <= datetime.now(timezone.utc),
        )
        .order_by(Match.kickoff_utc.asc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": m.id,
            "home_team": h.name,
            "home_code": h.code,
            "away_team": a.name,
            "away_code": a.code,
            "kickoff_utc": m.kickoff_utc,
            "stage": m.stage,
            "venue": m.venue,
            "status": m.status,
        }
        for m, h, a in rows
    ]


@router.get("/queue/hot-takes", dependencies=[Depends(require_admin)])
async def queue_hot_takes(db: AsyncSession = Depends(get_db), limit: int = 50):
    """Hot takes awaiting resolution — match has kicked off but resolved_at is null."""
    from datetime import datetime, timezone
    from sqlalchemy.orm import aliased
    Home = aliased(Team)
    Away = aliased(Team)
    stmt = (
        select(HotTake, Match, Home, Away)
        .join(Match, HotTake.match_id == Match.id)
        .join(Home, Match.home_team_id == Home.id)
        .join(Away, Match.away_team_id == Away.id)
        .where(
            HotTake.resolved_at.is_(None),
            Match.is_test.is_(False),
            Match.kickoff_utc <= datetime.now(timezone.utc),
        )
        .order_by(Match.kickoff_utc.asc(), HotTake.id.asc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": h.id,
            "prompt_text": h.prompt_text,
            "points_if_correct": h.points_if_correct,
            "match_id": h.match_id,
            "match_label": f"{home.name} vs {away.name}",
            "kickoff_utc": m.kickoff_utc,
        }
        for h, m, home, away in rows
    ]


# ===== Users (list + search) =====
@router.get("/users", dependencies=[Depends(require_admin)])
async def list_users(
    db: AsyncSession = Depends(get_db),
    q: str | None = None,
    limit: int = 200,
):
    """List users for the admin user-management panel. Optional `q` for search
    by display name / email / user_code."""
    from sqlalchemy import or_
    stmt = select(User).order_by(desc(User.created_at)).limit(limit)
    if q:
        needle = f"%{q.strip()}%"
        stmt = stmt.where(or_(
            User.display_name.ilike(needle),
            User.email.ilike(needle),
            User.user_code.ilike(needle),
        ))
    rows = (await db.scalars(stmt)).all()
    return [
        {
            "id": u.id, "email": u.email, "user_code": u.user_code,
            "display_name": u.display_name, "country": u.country,
            "total_points": u.total_points, "level": u.level,
            "current_streak": u.current_streak, "best_streak": u.best_streak,
            "created_at": u.created_at,
            "email_verified": u.email_verified_at is not None,
        }
        for u in rows
    ]


# ===== Universal PATCH + DELETE for entities =====
class TeamPatchIn(BaseModel):
    code: str | None = Field(default=None, min_length=2, max_length=3)
    name: str | None = Field(default=None, min_length=2, max_length=80)
    flag_url: str | None = None
    group_code: str | None = Field(default=None, max_length=1)


@router.patch("/teams/{team_id}", dependencies=[Depends(require_admin)])
async def update_team(team_id: int, data: TeamPatchIn, db: AsyncSession = Depends(get_db)):
    team = await db.scalar(select(Team).where(Team.id == team_id))
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(team, k, v)
    await db.commit()
    return {"ok": True}


@router.delete("/teams/{team_id}", dependencies=[Depends(require_admin)])
async def delete_team(team_id: int, db: AsyncSession = Depends(get_db)):
    team = await db.scalar(select(Team).where(Team.id == team_id))
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    await db.delete(team)
    await db.commit()
    return {"ok": True}


class MatchPatchIn(BaseModel):
    home_team_id: int | None = None
    away_team_id: int | None = None
    venue: str | None = None
    kickoff_utc: datetime | None = None
    stage: str | None = None
    status: str | None = None
    home_score: int | None = Field(default=None, ge=0, le=20)
    away_score: int | None = Field(default=None, ge=0, le=20)


@router.patch("/matches/{match_id}", dependencies=[Depends(require_admin)])
async def update_match(match_id: int, data: MatchPatchIn, db: AsyncSession = Depends(get_db)):
    m = await db.scalar(select(Match).where(Match.id == match_id))
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(m, k, v)
    await db.commit()
    return {"ok": True}


@router.delete("/matches/{match_id}", dependencies=[Depends(require_admin)])
async def delete_match(match_id: int, db: AsyncSession = Depends(get_db)):
    m = await db.scalar(select(Match).where(Match.id == match_id))
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")
    await db.delete(m)
    await db.commit()
    return {"ok": True}


class RewardTierPatchIn(BaseModel):
    name: str | None = None
    description: str | None = None
    points_required: int | None = Field(default=None, ge=1)
    image_url: str | None = None
    stock: int | None = Field(default=None, ge=0)
    type: str | None = None
    active: bool | None = None


@router.patch("/reward-tiers/{tier_id}", dependencies=[Depends(require_admin)])
async def update_reward(tier_id: int, data: RewardTierPatchIn, db: AsyncSession = Depends(get_db)):
    t = await db.scalar(select(RewardTier).where(RewardTier.id == tier_id))
    if not t:
        raise HTTPException(status_code=404, detail="Reward tier not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    await db.commit()
    return {"ok": True}


@router.delete("/reward-tiers/{tier_id}", dependencies=[Depends(require_admin)])
async def delete_reward(tier_id: int, db: AsyncSession = Depends(get_db)):
    t = await db.scalar(select(RewardTier).where(RewardTier.id == tier_id))
    if not t:
        raise HTTPException(status_code=404, detail="Reward tier not found")
    await db.delete(t)
    await db.commit()
    return {"ok": True}


class SponsorPatchIn(BaseModel):
    name: str | None = None
    logo_url: str | None = None
    banner_url: str | None = None
    target_url: str | None = None
    slot: str | None = None
    active_from: datetime | None = None
    active_to: datetime | None = None
    active: bool | None = None


@router.patch("/sponsors/{sponsor_id}", dependencies=[Depends(require_admin)])
async def update_sponsor(sponsor_id: int, data: SponsorPatchIn, db: AsyncSession = Depends(get_db)):
    s = await db.scalar(select(Sponsor).where(Sponsor.id == sponsor_id))
    if not s:
        raise HTTPException(status_code=404, detail="Sponsor not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    await db.commit()
    return {"ok": True}


@router.delete("/sponsors/{sponsor_id}", dependencies=[Depends(require_admin)])
async def delete_sponsor(sponsor_id: int, db: AsyncSession = Depends(get_db)):
    s = await db.scalar(select(Sponsor).where(Sponsor.id == sponsor_id))
    if not s:
        raise HTTPException(status_code=404, detail="Sponsor not found")
    await db.delete(s)
    await db.commit()
    return {"ok": True}


class ProductPatchIn(BaseModel):
    sponsor_id: int | None = None
    title: str | None = None
    image_url: str | None = None
    price: str | None = None
    affiliate_url: str | None = None
    commission_pct: int | None = Field(default=None, ge=0, le=100)
    active: bool | None = None


@router.patch("/affiliate-products/{pid}", dependencies=[Depends(require_admin)])
async def update_product(pid: int, data: ProductPatchIn, db: AsyncSession = Depends(get_db)):
    p = await db.scalar(select(AffiliateProduct).where(AffiliateProduct.id == pid))
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    await db.commit()
    return {"ok": True}


@router.delete("/affiliate-products/{pid}", dependencies=[Depends(require_admin)])
async def delete_product(pid: int, db: AsyncSession = Depends(get_db)):
    p = await db.scalar(select(AffiliateProduct).where(AffiliateProduct.id == pid))
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    await db.delete(p)
    await db.commit()
    return {"ok": True}


@router.delete("/hot-takes/{hot_take_id}", dependencies=[Depends(require_admin)])
async def delete_hot_take(hot_take_id: int, db: AsyncSession = Depends(get_db)):
    h = await db.scalar(select(HotTake).where(HotTake.id == hot_take_id))
    if not h:
        raise HTTPException(status_code=404, detail="Hot take not found")
    await db.delete(h)
    await db.commit()
    return {"ok": True}


# ===== Sponsor accounts (approve / suspend self-service sponsors) =====
@router.get("/sponsor-accounts", dependencies=[Depends(require_admin)])
async def list_sponsor_accounts(db: AsyncSession = Depends(get_db), status: str | None = None):
    stmt = select(SponsorAccount).order_by(desc(SponsorAccount.created_at))
    if status:
        stmt = stmt.where(SponsorAccount.status == status)
    rows = (await db.scalars(stmt)).all()
    return [
        {
            "id": s.id,
            "email": s.email,
            "company_name": s.company_name,
            "contact_name": s.contact_name,
            "logo_url": s.logo_url,
            "status": s.status,
            "approved_at": s.approved_at,
            "created_at": s.created_at,
        }
        for s in rows
    ]


class SponsorAccountStatusIn(BaseModel):
    status: str = Field(pattern="^(pending|approved|suspended)$")


@router.post("/sponsor-accounts/{sponsor_id}/status", dependencies=[Depends(require_admin)])
async def set_sponsor_account_status(sponsor_id: int, data: SponsorAccountStatusIn, db: AsyncSession = Depends(get_db)):
    s = await db.scalar(select(SponsorAccount).where(SponsorAccount.id == sponsor_id))
    if not s:
        raise HTTPException(status_code=404, detail="Sponsor account not found")
    s.status = data.status
    s.approved_at = datetime.now(timezone.utc) if data.status == "approved" else None
    await db.commit()
    return {"ok": True, "id": s.id, "status": s.status}


# ===== Match rewards (approve / reject sponsor-uploaded prizes) =====
@router.get("/match-rewards", dependencies=[Depends(require_admin)])
async def list_admin_match_rewards(db: AsyncSession = Depends(get_db), status: str | None = None, limit: int = 200):
    from sqlalchemy.orm import aliased
    Home = aliased(Team)
    Away = aliased(Team)
    stmt = (
        select(MatchReward, SponsorAccount, Home, Away, Match)
        .join(SponsorAccount, MatchReward.sponsor_account_id == SponsorAccount.id)
        .join(Match, MatchReward.match_id == Match.id)
        .join(Home, Match.home_team_id == Home.id)
        .join(Away, Match.away_team_id == Away.id)
        .order_by(desc(MatchReward.created_at))
        .limit(limit)
    )
    if status:
        stmt = stmt.where(MatchReward.status == status)
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "description": r.description,
            "type": r.type,
            "image_url": r.image_url,
            "quantity": r.quantity,
            "status": r.status,
            "admin_notes": r.admin_notes,
            "match_id": r.match_id,
            "match_label": f"{h.name} vs {a.name}",
            "kickoff_utc": m.kickoff_utc,
            "sponsor_id": sp.id,
            "sponsor_name": sp.company_name,
            "created_at": r.created_at,
        }
        for r, sp, h, a, m in rows
    ]


class MatchRewardReviewIn(BaseModel):
    status: str = Field(pattern="^(approved|rejected|pending)$")
    admin_notes: str | None = None


@router.post("/match-rewards/{reward_id}/review", dependencies=[Depends(require_admin)])
async def review_match_reward(reward_id: int, data: MatchRewardReviewIn, db: AsyncSession = Depends(get_db)):
    r = await db.scalar(select(MatchReward).where(MatchReward.id == reward_id))
    if not r:
        raise HTTPException(status_code=404, detail="Match reward not found")
    r.status = data.status
    r.approved_at = datetime.now(timezone.utc) if data.status == "approved" else None
    if data.admin_notes is not None:
        r.admin_notes = data.admin_notes
    await db.commit()
    return {"ok": True, "id": r.id, "status": r.status}


@router.get("/stats", dependencies=[Depends(require_admin)])
async def admin_stats(db: AsyncSession = Depends(get_db)):
    users_count = await db.scalar(select(func.count(User.id)))
    matches_count = await db.scalar(select(func.count(Match.id)))
    final_matches = await db.scalar(select(func.count(Match.id)).where(Match.status == "final"))
    predictions_count = await db.scalar(select(func.count(Prediction.id)))
    pending_redemptions = await db.scalar(select(func.count(Redemption.id)).where(Redemption.status == "pending"))
    sponsors_pending = await db.scalar(select(func.count(SponsorAccount.id)).where(SponsorAccount.status == "pending"))
    match_rewards_pending = await db.scalar(select(func.count(MatchReward.id)).where(MatchReward.status == "pending"))
    return {
        "users": users_count,
        "matches_total": matches_count,
        "matches_final": final_matches,
        "predictions": predictions_count,
        "redemptions_pending": pending_redemptions,
        "sponsors_pending": sponsors_pending,
        "match_rewards_pending": match_rewards_pending,
    }
