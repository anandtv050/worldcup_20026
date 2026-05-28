import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_optional_user
from app.models import AffiliateProduct, ClickLog, Sponsor, User
from app.schemas import AffiliateProductOut, SponsorOut

router = APIRouter(tags=["shop"])


@router.get("/shop/products", response_model=list[AffiliateProductOut])
async def list_products(db: AsyncSession = Depends(get_db)) -> list[AffiliateProduct]:
    stmt = select(AffiliateProduct).where(AffiliateProduct.active.is_(True)).order_by(AffiliateProduct.id.desc())
    return list((await db.scalars(stmt)).all())


@router.get("/shop/click/{product_id}")
async def click_through(
    product_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    product = await db.scalar(
        select(AffiliateProduct).where(AffiliateProduct.id == product_id, AffiliateProduct.active.is_(True))
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    ip = request.client.host if request.client else ""
    ip_hash = hashlib.sha256(ip.encode()).hexdigest()[:32] if ip else None
    ua = request.headers.get("user-agent", "")[:300]

    db.add(
        ClickLog(
            user_id=user.id if user else None,
            affiliate_product_id=product.id,
            ip_hash=ip_hash,
            user_agent=ua,
        )
    )
    await db.commit()
    return RedirectResponse(url=product.affiliate_url, status_code=302)


@router.get("/sponsors", response_model=list[SponsorOut])
async def active_sponsors(
    db: AsyncSession = Depends(get_db),
    slot: str | None = None,
) -> list[Sponsor]:
    now = datetime.now(timezone.utc)
    stmt = select(Sponsor).where(
        Sponsor.active.is_(True),
        or_(Sponsor.active_from.is_(None), Sponsor.active_from <= now),
        or_(Sponsor.active_to.is_(None), Sponsor.active_to >= now),
    )
    if slot:
        stmt = stmt.where(Sponsor.slot == slot)
    return list((await db.scalars(stmt)).all())
