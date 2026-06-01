"""
Public, read-only view of sponsor-funded match-winner prizes. Only rewards an
admin has approved are exposed here, so the user app can show
"🏆 Win <prize> from <sponsor>" on a match.
"""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import MatchReward, SponsorAccount

router = APIRouter(prefix="/match-rewards", tags=["match-rewards"])


@router.get("/match/{match_id}")
async def rewards_for_match(match_id: int, db: AsyncSession = Depends(get_db)):
    stmt = (
        select(MatchReward, SponsorAccount)
        .join(SponsorAccount, MatchReward.sponsor_account_id == SponsorAccount.id)
        .where(MatchReward.match_id == match_id, MatchReward.status == "approved")
        .order_by(MatchReward.created_at.asc())
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "description": r.description,
            "type": r.type,
            "image_url": r.image_url,
            "quantity": r.quantity,
            "sponsor_name": s.company_name,
            "sponsor_logo_url": s.logo_url,
        }
        for r, s in rows
    ]
