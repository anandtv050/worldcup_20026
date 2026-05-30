from datetime import datetime, timezone
from urllib.parse import urlencode

import httpx
from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import PointsLedger, User
from app.schemas import LoginIn, SignupIn, UserOut
from app.security import create_jwt, hash_password, verify_password
from app.user_codes import REFERRAL_BONUS, allocate_user_code, normalize_code

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

oauth = OAuth()
if settings.google_oauth_enabled:
    oauth.register(
        name="google",
        client_id=settings.GOOGLE_CLIENT_ID,
        client_secret=settings.GOOGLE_CLIENT_SECRET,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="auth_token",
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        domain=settings.COOKIE_DOMAIN if settings.COOKIE_DOMAIN != "localhost" else None,
        max_age=settings.JWT_EXPIRES_MIN * 60,
        path="/",
    )


@router.post("/signup", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def signup(data: SignupIn, response: Response, db: AsyncSession = Depends(get_db)) -> User:
    existing = await db.scalar(select(User).where(User.email == data.email))
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    # Look up referrer (if any) before creating the new user
    ref_code = normalize_code(data.referral_code)
    referrer: User | None = None
    if ref_code:
        referrer = await db.scalar(select(User).where(User.user_code == ref_code))
        # Silent fail if invalid — don't block signup on bad code, just skip the bonus

    user_code = await allocate_user_code(db)
    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        display_name=data.display_name,
        user_code=user_code,
        referred_by=referrer.id if referrer else None,
        country=data.country.upper() if data.country else None,
        tz=data.tz or "UTC",
        whatsapp_phone=data.whatsapp_phone,
        whatsapp_optin=data.whatsapp_optin,
        email_verified_at=datetime.now(timezone.utc) if not settings.email_enabled else None,
    )
    db.add(user)
    await db.flush()  # need user.id for ledger rows

    # Award referral bonuses (idempotent via ledger unique constraint)
    if referrer:
        db.add(PointsLedger(
            user_id=user.id, delta=REFERRAL_BONUS, reason="referral_signup",
            ref_table="users", ref_id=referrer.id,
            note=f"Joined via {referrer.user_code}",
        ))
        user.total_points += REFERRAL_BONUS
        user.xp += REFERRAL_BONUS

        db.add(PointsLedger(
            user_id=referrer.id, delta=REFERRAL_BONUS, reason="referral_reward",
            ref_table="users", ref_id=user.id,
            note=f"Referred {user.display_name}",
        ))
        referrer.total_points += REFERRAL_BONUS
        referrer.xp += REFERRAL_BONUS

    await db.commit()
    await db.refresh(user)

    _set_auth_cookie(response, create_jwt(user.id))
    return user


@router.post("/login", response_model=UserOut)
async def login(data: LoginIn, response: Response, db: AsyncSession = Depends(get_db)) -> User:
    user = await db.scalar(select(User).where(User.email == data.email))
    if not user or not user.password_hash or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    _set_auth_cookie(response, create_jwt(user.id))
    return user


@router.post("/logout")
async def logout(response: Response) -> dict:
    response.delete_cookie("auth_token", path="/")
    return {"ok": True}


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    # Daily login bonus: idempotent via ledger uq, +1 point per day.
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    date_int = int(today.replace("-", ""))
    from sqlalchemy import text as sql_text
    result = await db.execute(
        sql_text(
            """
            INSERT INTO points_ledger (user_id, delta, reason, ref_table, ref_id, note)
            VALUES (:u, 1, 'daily_login', 'date', :d, :n)
            ON CONFLICT ON CONSTRAINT uq_ledger_idempotency DO NOTHING
            RETURNING id
            """
        ),
        {"u": user.id, "d": date_int, "n": today},
    )
    inserted = result.first()
    if inserted:
        await db.execute(
            sql_text("UPDATE users SET total_points = total_points + 1, xp = xp + 1 WHERE id = :u"),
            {"u": user.id},
        )
        await db.commit()
        await db.refresh(user)
    else:
        await db.commit()  # close out the no-op tx cleanly
    return user


# ===== Google OAuth =====
@router.get("/google/login")
async def google_login(request: Request):
    if not settings.google_oauth_enabled:
        raise HTTPException(status_code=503, detail="Google login is not configured")
    return await oauth.google.authorize_redirect(request, settings.GOOGLE_REDIRECT_URI)


@router.get("/google/callback")
async def google_callback(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    if not settings.google_oauth_enabled:
        raise HTTPException(status_code=503, detail="Google login is not configured")
    try:
        token = await oauth.google.authorize_access_token(request)
    except Exception:
        raise HTTPException(status_code=400, detail="Google authentication failed")

    info = token.get("userinfo") or {}
    google_sub = info.get("sub")
    email = info.get("email")
    if not google_sub or not email:
        raise HTTPException(status_code=400, detail="Missing Google profile data")

    user = await db.scalar(select(User).where(User.google_sub == google_sub))
    if not user:
        user = await db.scalar(select(User).where(User.email == email))
        if user:
            user.google_sub = google_sub
        else:
            user = User(
                email=email,
                google_sub=google_sub,
                display_name=info.get("name") or email.split("@")[0],
                avatar_url=info.get("picture"),
                email_verified_at=datetime.now(timezone.utc),
                tz="UTC",
            )
            db.add(user)
    await db.commit()
    await db.refresh(user)

    auth_token = create_jwt(user.id)
    redirect = f"{settings.WEB_BASE_URL}/auth/callback?{urlencode({'ok': '1'})}"
    response = Response(status_code=302, headers={"Location": redirect})
    _set_auth_cookie(response, auth_token)
    return response
