from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.sessions import SessionMiddleware

from app.config import get_settings
from app.redis_client import redis_client
from app.routers import (
    auth as auth_router,
    matches as matches_router,
    predictions as predictions_router,
    hot_takes as hot_takes_router,
    leaderboard as leaderboard_router,
    profile as profile_router,
    rewards as rewards_router,
    shop as shop_router,
    admin as admin_router,
    share as share_router,
    leagues as leagues_router,
    users as users_router,
    takes as takes_router,
    sponsors_portal as sponsors_portal_router,
    match_rewards as match_rewards_router,
)

settings = get_settings()
limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    try:
        await redis_client.aclose()
    except Exception:
        pass


app = FastAPI(
    title="World Cup 2026 Prediction Hub API",
    version="0.1.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    SessionMiddleware,
    secret_key=settings.APP_SECRET,
    session_cookie="wc_session",
    same_site="lax",
    https_only=settings.COOKIE_SECURE,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if settings.is_prod:
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    return response


@app.get("/healthz")
async def healthz() -> dict:
    return {"ok": True, "env": settings.APP_ENV}


@app.get("/")
async def root() -> dict:
    return {
        "service": "World Cup 2026 Prediction Hub API",
        "docs": "/docs",
        "health": "/healthz",
    }


app.include_router(auth_router.router)
app.include_router(matches_router.router)
app.include_router(predictions_router.router)
app.include_router(hot_takes_router.router)
app.include_router(leaderboard_router.router)
app.include_router(profile_router.router)
app.include_router(rewards_router.router)
app.include_router(shop_router.router)
app.include_router(admin_router.router)
app.include_router(share_router.router)
app.include_router(leagues_router.router)
app.include_router(users_router.router)
app.include_router(takes_router.router)
app.include_router(sponsors_portal_router.router)
app.include_router(match_rewards_router.router)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    # Never leak internal errors to clients in prod
    if settings.is_prod:
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})
    return JSONResponse(status_code=500, content={"detail": str(exc)})
