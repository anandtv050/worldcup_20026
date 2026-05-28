from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import PointsLedger, Redemption, RewardTier, User
from app.schemas import RedemptionIn, RedemptionOut, RewardTierOut

router = APIRouter(prefix="/rewards", tags=["rewards"])


@router.get("/tiers", response_model=list[RewardTierOut])
async def list_tiers(db: AsyncSession = Depends(get_db)) -> list[RewardTier]:
    stmt = select(RewardTier).where(RewardTier.active.is_(True)).order_by(RewardTier.points_required.asc())
    return list((await db.scalars(stmt)).all())


@router.post("/redeem", response_model=RedemptionOut, status_code=201)
async def redeem(
    data: RedemptionIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Redemption:
    # Atomic: lock reward tier row + user row in one transaction
    tier = await db.scalar(
        select(RewardTier).where(RewardTier.id == data.reward_tier_id).with_for_update()
    )
    if not tier or not tier.active:
        raise HTTPException(status_code=404, detail="Reward tier not available")
    if tier.stock <= 0:
        raise HTTPException(status_code=409, detail="Out of stock")

    db_user = await db.scalar(select(User).where(User.id == user.id).with_for_update())
    if db_user.total_points < tier.points_required:
        raise HTTPException(status_code=402, detail="Not enough points")

    # Deduct points + decrement stock + write ledger + create redemption — all in one tx
    db_user.total_points -= tier.points_required
    tier.stock -= 1
    redemption = Redemption(
        user_id=user.id,
        reward_tier_id=tier.id,
        points_spent=tier.points_required,
        status="pending",
        shipping_json=data.shipping,
    )
    db.add(redemption)
    await db.flush()

    db.add(
        PointsLedger(
            user_id=user.id,
            delta=-tier.points_required,
            reason="redeem",
            ref_table="redemptions",
            ref_id=redemption.id,
            note=f"Redeemed: {tier.name}",
        )
    )
    await db.commit()
    await db.refresh(redemption)
    return redemption


@router.get("/my-redemptions", response_model=list[RedemptionOut])
async def my_redemptions(
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)
) -> list[Redemption]:
    stmt = (
        select(Redemption)
        .where(Redemption.user_id == user.id)
        .order_by(Redemption.created_at.desc())
    )
    return list((await db.scalars(stmt)).all())
