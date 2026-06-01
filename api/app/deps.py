from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import SponsorAccount, User
from app.security import decode_jwt


async def get_current_user(
    auth_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
) -> User:
    if not auth_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    try:
        payload = decode_jwt(auth_token)
        user_id = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


async def get_optional_user(
    auth_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if not auth_token:
        return None
    try:
        payload = decode_jwt(auth_token)
        user_id = int(payload["sub"])
        return await db.scalar(select(User).where(User.id == user_id))
    except Exception:
        return None


async def get_current_sponsor_any(
    sponsor_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
) -> SponsorAccount:
    """Any authenticated sponsor, regardless of approval status. Reads the
    dedicated `sponsor_token` cookie (separate from users' `auth_token`) and
    requires role=sponsor in the JWT. Used for /me and /logout so a pending
    sponsor can still see their own status."""
    if not sponsor_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    try:
        payload = decode_jwt(sponsor_token)
        if payload.get("role") != "sponsor":
            raise ValueError("wrong role")
        sponsor_id = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    sponsor = await db.scalar(select(SponsorAccount).where(SponsorAccount.id == sponsor_id))
    if not sponsor:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sponsor not found")
    return sponsor


async def get_current_sponsor(
    sponsor: SponsorAccount = Depends(get_current_sponsor_any),
) -> SponsorAccount:
    """An approved sponsor. Gates all reward create/edit operations behind
    admin approval."""
    if sponsor.status == "suspended":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account suspended")
    if sponsor.status != "approved":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account pending admin approval")
    return sponsor
