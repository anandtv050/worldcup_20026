"""
Friend leagues (user-created teams).

A user creates a league -> gets an 8-character invite code -> shares it with
friends. Friends join via the code and the league has its own leaderboard
computed from the standard total_points field.

Endpoints:
  POST   /leagues              -> create
  POST   /leagues/join         -> join via invite code
  GET    /leagues/mine         -> all leagues I'm in
  GET    /leagues/{id}         -> details (members + leaderboard)
  POST   /leagues/{id}/leave   -> leave a league (owner can't leave; must delete)
  DELETE /leagues/{id}         -> delete (owner only)
"""
from __future__ import annotations

import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import User, UserTeam, UserTeamMember

router = APIRouter(prefix="/leagues", tags=["leagues"])


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return (base or "team")[:30]


def _gen_invite_code() -> str:
    # 8 char URL-safe code; readable + collision-resistant enough for friend groups
    return secrets.token_urlsafe(6)[:8].upper().replace("_", "X").replace("-", "X")


class LeagueCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str | None = Field(default=None, max_length=500)
    max_members: int = Field(default=50, ge=2, le=500)


class LeagueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    invite_code: str
    owner_user_id: int
    member_count: int
    description: str | None
    created_at: object  # datetime


class LeagueMemberOut(BaseModel):
    user_id: int
    display_name: str
    avatar_url: str | None
    country: str | None
    total_points: int
    level: int
    role: str
    is_you: bool


class LeagueDetailOut(BaseModel):
    league: LeagueOut
    members: list[LeagueMemberOut]
    your_rank: int | None


class JoinIn(BaseModel):
    invite_code: str = Field(min_length=4, max_length=12)


async def _count_members(db: AsyncSession, league_id: int) -> int:
    from sqlalchemy import func
    return await db.scalar(
        select(func.count(UserTeamMember.id)).where(UserTeamMember.user_team_id == league_id)
    ) or 0


async def _ensure_member(db: AsyncSession, league_id: int, user_id: int) -> UserTeamMember:
    m = await db.scalar(
        select(UserTeamMember).where(
            UserTeamMember.user_team_id == league_id, UserTeamMember.user_id == user_id
        )
    )
    if not m:
        raise HTTPException(status_code=403, detail="You are not a member of this league")
    return m


@router.post("", response_model=LeagueOut, status_code=201)
async def create_league(
    data: LeagueCreateIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Unique slug — append a short suffix if needed
    base_slug = _slugify(data.name)
    for attempt in range(10):
        slug = base_slug if attempt == 0 else f"{base_slug}-{secrets.token_hex(2)}"
        invite_code = _gen_invite_code()
        league = UserTeam(
            name=data.name,
            slug=slug,
            invite_code=invite_code,
            owner_user_id=user.id,
            max_members=data.max_members,
            description=data.description,
        )
        db.add(league)
        try:
            await db.flush()
        except IntegrityError:
            await db.rollback()
            continue
        # Auto-join owner as 'owner'
        db.add(UserTeamMember(user_team_id=league.id, user_id=user.id, role="owner"))
        await db.commit()
        await db.refresh(league)
        return LeagueOut(
            id=league.id,
            name=league.name,
            slug=league.slug,
            invite_code=league.invite_code,
            owner_user_id=league.owner_user_id,
            member_count=1,
            description=league.description,
            created_at=league.created_at,
        )
    raise HTTPException(status_code=500, detail="Could not allocate unique slug")


@router.post("/join", response_model=LeagueOut)
async def join_league(
    data: JoinIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    league = await db.scalar(
        select(UserTeam).where(UserTeam.invite_code == data.invite_code.upper().strip())
    )
    if not league:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    existing = await db.scalar(
        select(UserTeamMember).where(
            UserTeamMember.user_team_id == league.id, UserTeamMember.user_id == user.id
        )
    )
    if existing:
        # idempotent — already a member, just return the league
        count = await _count_members(db, league.id)
        return LeagueOut(
            id=league.id, name=league.name, slug=league.slug, invite_code=league.invite_code,
            owner_user_id=league.owner_user_id, member_count=count,
            description=league.description, created_at=league.created_at,
        )
    count = await _count_members(db, league.id)
    if count >= league.max_members:
        raise HTTPException(status_code=409, detail="League is full")
    db.add(UserTeamMember(user_team_id=league.id, user_id=user.id, role="member"))
    await db.commit()
    return LeagueOut(
        id=league.id, name=league.name, slug=league.slug, invite_code=league.invite_code,
        owner_user_id=league.owner_user_id, member_count=count + 1,
        description=league.description, created_at=league.created_at,
    )


@router.get("/mine", response_model=list[LeagueOut])
async def my_leagues(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from sqlalchemy import func
    stmt = (
        select(UserTeam, func.count(UserTeamMember.id))
        .join(UserTeamMember, UserTeamMember.user_team_id == UserTeam.id)
        .where(
            UserTeam.id.in_(
                select(UserTeamMember.user_team_id).where(UserTeamMember.user_id == user.id)
            )
        )
        .group_by(UserTeam.id)
        .order_by(desc(UserTeam.created_at))
    )
    rows = (await db.execute(stmt)).all()
    return [
        LeagueOut(
            id=league.id, name=league.name, slug=league.slug, invite_code=league.invite_code,
            owner_user_id=league.owner_user_id, member_count=count,
            description=league.description, created_at=league.created_at,
        )
        for league, count in rows
    ]


@router.get("/{league_id}", response_model=LeagueDetailOut)
async def league_detail(
    league_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    league = await db.scalar(select(UserTeam).where(UserTeam.id == league_id))
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    await _ensure_member(db, league_id, user.id)

    # Leaderboard: join members with users, order by total_points desc
    stmt = (
        select(User, UserTeamMember.role)
        .join(UserTeamMember, UserTeamMember.user_id == User.id)
        .where(UserTeamMember.user_team_id == league_id)
        .order_by(desc(User.total_points), User.id)
    )
    rows = (await db.execute(stmt)).all()

    members = [
        LeagueMemberOut(
            user_id=u.id,
            display_name=u.display_name,
            avatar_url=u.avatar_url,
            country=u.country,
            total_points=u.total_points,
            level=u.level,
            role=role,
            is_you=(u.id == user.id),
        )
        for u, role in rows
    ]
    your_rank: int | None = next((i + 1 for i, m in enumerate(members) if m.is_you), None)

    return LeagueDetailOut(
        league=LeagueOut(
            id=league.id, name=league.name, slug=league.slug, invite_code=league.invite_code,
            owner_user_id=league.owner_user_id, member_count=len(members),
            description=league.description, created_at=league.created_at,
        ),
        members=members,
        your_rank=your_rank,
    )


class AddMemberIn(BaseModel):
    user_id: int


@router.post("/{league_id}/add-member", response_model=LeagueOut)
async def add_member(
    league_id: int,
    data: AddMemberIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Owner adds a friend directly to the squad — no consent step (Clash/FF style).
    The added user sees the squad on their next /leagues/mine load."""
    league = await db.scalar(select(UserTeam).where(UserTeam.id == league_id))
    if not league:
        raise HTTPException(status_code=404, detail="Squad not found")
    if league.owner_user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the owner can add members")
    target = await db.scalar(select(User).where(User.id == data.user_id))
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    existing = await db.scalar(
        select(UserTeamMember).where(
            UserTeamMember.user_team_id == league_id, UserTeamMember.user_id == data.user_id
        )
    )
    count = await _count_members(db, league_id)
    if existing:
        # idempotent
        return LeagueOut(
            id=league.id, name=league.name, slug=league.slug, invite_code=league.invite_code,
            owner_user_id=league.owner_user_id, member_count=count,
            description=league.description, created_at=league.created_at,
        )
    if count >= league.max_members:
        raise HTTPException(status_code=409, detail="Squad is full")
    db.add(UserTeamMember(user_team_id=league_id, user_id=data.user_id, role="member"))
    await db.commit()
    return LeagueOut(
        id=league.id, name=league.name, slug=league.slug, invite_code=league.invite_code,
        owner_user_id=league.owner_user_id, member_count=count + 1,
        description=league.description, created_at=league.created_at,
    )


@router.post("/{league_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
async def leave_league(
    league_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    league = await db.scalar(select(UserTeam).where(UserTeam.id == league_id))
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    if league.owner_user_id == user.id:
        raise HTTPException(status_code=400, detail="Owner can't leave; delete the league instead")
    member = await db.scalar(
        select(UserTeamMember).where(
            UserTeamMember.user_team_id == league_id, UserTeamMember.user_id == user.id
        )
    )
    if not member:
        raise HTTPException(status_code=404, detail="You are not in this league")
    await db.delete(member)
    await db.commit()


@router.delete("/{league_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_league(
    league_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    league = await db.scalar(select(UserTeam).where(UserTeam.id == league_id))
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    if league.owner_user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the owner can delete")
    await db.delete(league)
    await db.commit()
