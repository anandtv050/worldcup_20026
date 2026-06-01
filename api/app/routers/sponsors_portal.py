"""
Sponsor self-service portal. Sponsors sign up (status='pending'), an admin
approves them, and approved sponsors upload match-winner rewards (which then
also need per-reward admin approval before users see them).

Auth: email/password -> JWT with role='sponsor' in a dedicated `sponsor_token`
cookie, kept separate from the users' `auth_token` so the two never collide.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import aliased
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.deps import get_current_sponsor, get_current_sponsor_any
from app.models import Match, MatchReward, SponsorAccount, Team
from app.security import create_jwt, hash_password, verify_password

router = APIRouter(prefix="/sponsor", tags=["sponsor"])
settings = get_settings()

REWARD_TYPES = {"turf", "jersey", "voucher", "other"}


def _set_sponsor_cookie(response: Response, sponsor_id: int) -> None:
    token = create_jwt(sponsor_id, extra={"role": "sponsor"})
    response.set_cookie(
        key="sponsor_token",
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        domain=settings.COOKIE_DOMAIN if settings.COOKIE_DOMAIN != "localhost" else None,
        max_age=settings.JWT_EXPIRES_MIN * 60,
        path="/",
    )


# ===== Schemas =====
class SponsorSignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    company_name: str = Field(min_length=2, max_length=120)
    contact_name: str | None = Field(default=None, max_length=120)
    logo_url: str | None = Field(default=None, max_length=500)


class SponsorLoginIn(BaseModel):
    email: EmailStr
    password: str


class SponsorOut(BaseModel):
    id: int
    email: str
    company_name: str
    contact_name: str | None
    logo_url: str | None
    status: str


def _sponsor_out(s: SponsorAccount) -> SponsorOut:
    return SponsorOut(
        id=s.id, email=s.email, company_name=s.company_name,
        contact_name=s.contact_name, logo_url=s.logo_url, status=s.status,
    )


# ===== Auth =====
@router.post("/signup", response_model=SponsorOut, status_code=status.HTTP_201_CREATED)
async def sponsor_signup(data: SponsorSignupIn, response: Response, db: AsyncSession = Depends(get_db)) -> SponsorOut:
    existing = await db.scalar(select(SponsorAccount).where(SponsorAccount.email == data.email))
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    sponsor = SponsorAccount(
        email=data.email,
        password_hash=hash_password(data.password),
        company_name=data.company_name,
        contact_name=data.contact_name,
        logo_url=data.logo_url,
        status="pending",
    )
    db.add(sponsor)
    await db.commit()
    await db.refresh(sponsor)
    # Log them in immediately so the portal can show the "pending approval" screen.
    _set_sponsor_cookie(response, sponsor.id)
    return _sponsor_out(sponsor)


@router.post("/login", response_model=SponsorOut)
async def sponsor_login(data: SponsorLoginIn, response: Response, db: AsyncSession = Depends(get_db)) -> SponsorOut:
    sponsor = await db.scalar(select(SponsorAccount).where(SponsorAccount.email == data.email))
    if not sponsor or not verify_password(data.password, sponsor.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    _set_sponsor_cookie(response, sponsor.id)
    return _sponsor_out(sponsor)


@router.post("/logout")
async def sponsor_logout(response: Response) -> dict:
    response.delete_cookie("sponsor_token", path="/")
    return {"ok": True}


@router.get("/me", response_model=SponsorOut)
async def sponsor_me(sponsor: SponsorAccount = Depends(get_current_sponsor_any)) -> SponsorOut:
    return _sponsor_out(sponsor)


# ===== Matches a sponsor can attach a reward to =====
@router.get("/matches", dependencies=[Depends(get_current_sponsor)])
async def sponsor_matches(db: AsyncSession = Depends(get_db), limit: int = 200):
    """Upcoming / non-final fixtures the sponsor can attach a prize to,
    labelled with team names so they don't need a lookup."""
    Home = aliased(Team)
    Away = aliased(Team)
    stmt = (
        select(Match, Home, Away)
        .join(Home, Match.home_team_id == Home.id)
        .join(Away, Match.away_team_id == Away.id)
        .where(Match.is_test.is_(False), Match.status != "final")
        .order_by(Match.kickoff_utc.asc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": m.id,
            "label": f"{h.name} vs {a.name}",
            "kickoff_utc": m.kickoff_utc,
            "stage": m.stage,
        }
        for m, h, a in rows
    ]


# ===== Rewards (owned by this sponsor) =====
class MatchRewardIn(BaseModel):
    match_id: int
    title: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    type: str = "voucher"
    image_url: str | None = Field(default=None, max_length=500)
    quantity: int = Field(default=1, ge=1, le=1000)


class MatchRewardPatchIn(BaseModel):
    match_id: int | None = None
    title: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    type: str | None = None
    image_url: str | None = Field(default=None, max_length=500)
    quantity: int | None = Field(default=None, ge=1, le=1000)


def _reward_out(r: MatchReward, match_label: str | None = None) -> dict:
    return {
        "id": r.id,
        "match_id": r.match_id,
        "match_label": match_label,
        "title": r.title,
        "description": r.description,
        "type": r.type,
        "image_url": r.image_url,
        "quantity": r.quantity,
        "status": r.status,
        "admin_notes": r.admin_notes,
        "created_at": r.created_at,
    }


async def _match_labels(db: AsyncSession, match_ids: list[int]) -> dict[int, str]:
    if not match_ids:
        return {}
    Home = aliased(Team)
    Away = aliased(Team)
    rows = (await db.execute(
        select(Match.id, Home.name, Away.name)
        .join(Home, Match.home_team_id == Home.id)
        .join(Away, Match.away_team_id == Away.id)
        .where(Match.id.in_(match_ids))
    )).all()
    return {mid: f"{h} vs {a}" for mid, h, a in rows}


@router.get("/rewards")
async def list_my_rewards(
    db: AsyncSession = Depends(get_db),
    sponsor: SponsorAccount = Depends(get_current_sponsor),
):
    rows = list((await db.scalars(
        select(MatchReward)
        .where(MatchReward.sponsor_account_id == sponsor.id)
        .order_by(MatchReward.created_at.desc())
    )).all())
    labels = await _match_labels(db, [r.match_id for r in rows])
    return [_reward_out(r, labels.get(r.match_id)) for r in rows]


@router.post("/rewards", status_code=status.HTTP_201_CREATED)
async def create_my_reward(
    data: MatchRewardIn,
    db: AsyncSession = Depends(get_db),
    sponsor: SponsorAccount = Depends(get_current_sponsor),
):
    if data.type not in REWARD_TYPES:
        raise HTTPException(status_code=422, detail=f"type must be one of {sorted(REWARD_TYPES)}")
    match = await db.scalar(select(Match).where(Match.id == data.match_id))
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    reward = MatchReward(
        sponsor_account_id=sponsor.id,
        match_id=data.match_id,
        title=data.title,
        description=data.description,
        type=data.type,
        image_url=data.image_url,
        quantity=data.quantity,
        status="pending",
    )
    db.add(reward)
    await db.commit()
    await db.refresh(reward)
    return {"id": reward.id, "status": reward.status}


async def _owned_reward(db: AsyncSession, reward_id: int, sponsor_id: int) -> MatchReward:
    reward = await db.scalar(select(MatchReward).where(MatchReward.id == reward_id))
    if not reward or reward.sponsor_account_id != sponsor_id:
        raise HTTPException(status_code=404, detail="Reward not found")
    return reward


@router.patch("/rewards/{reward_id}")
async def update_my_reward(
    reward_id: int,
    data: MatchRewardPatchIn,
    db: AsyncSession = Depends(get_db),
    sponsor: SponsorAccount = Depends(get_current_sponsor),
):
    reward = await _owned_reward(db, reward_id, sponsor.id)
    fields = data.model_dump(exclude_unset=True)
    if "type" in fields and fields["type"] not in REWARD_TYPES:
        raise HTTPException(status_code=422, detail=f"type must be one of {sorted(REWARD_TYPES)}")
    if "match_id" in fields:
        match = await db.scalar(select(Match).where(Match.id == fields["match_id"]))
        if not match:
            raise HTTPException(status_code=404, detail="Match not found")
    for k, v in fields.items():
        setattr(reward, k, v)
    # Any edit re-enters the approval queue.
    reward.status = "pending"
    reward.approved_at = None
    reward.admin_notes = None
    await db.commit()
    return {"ok": True, "status": reward.status}


@router.delete("/rewards/{reward_id}")
async def delete_my_reward(
    reward_id: int,
    db: AsyncSession = Depends(get_db),
    sponsor: SponsorAccount = Depends(get_current_sponsor),
):
    reward = await _owned_reward(db, reward_id, sponsor.id)
    await db.delete(reward)
    await db.commit()
    return {"ok": True}
