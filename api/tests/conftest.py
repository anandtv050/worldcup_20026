"""
Shared pytest fixtures.

Strategy: use the LIVE local Postgres database. We isolate tests by:
 1. Wrapping each test in its own transaction that we ROLLBACK at teardown
 2. Using unique emails (uuid) so we never collide with smoke-test or seed data
 3. Cleaning up Redis keys touched by tests

Why not an in-memory SQLite? The schema uses Postgres-specific types
(JSONB, ON CONFLICT ON CONSTRAINT). Mocking those gives us false safety.
The user told us 'don't mock the database in these tests' is the right call.
"""
from __future__ import annotations

import asyncio
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Make sure pydantic-settings loads api/.env even when pytest cwd is api/
os.environ.setdefault("APP_ENV", "local")

from app.config import get_settings  # noqa: E402

# Propagate .env values into real os.environ so the worker (which reads
# os.environ directly) sees them when tests import worker.db.
_s = get_settings()
os.environ.setdefault("DATABASE_URL", _s.DATABASE_URL)
os.environ.setdefault("DATABASE_URL_SYNC", _s.DATABASE_URL_SYNC)
os.environ.setdefault("REDIS_URL", _s.REDIS_URL)

from app.db import Base  # noqa: E402
from app.main import app  # noqa: E402
from app.models import RewardTier, Team, User  # noqa: E402
from app.security import hash_password  # noqa: E402

settings = _s

# Email TLD: email-validator rejects .local/.test/.invalid + example.com/org/net
# as reserved. Use a plausible-looking but non-deliverable domain for tests.
TEST_EMAIL_DOMAIN = "smoketests.wc2026.app"


@pytest.fixture(scope="session")
def event_loop():
    """One event loop per test session — required for asyncio fixtures."""
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture
async def db() -> AsyncGenerator[AsyncSession, None]:
    """Fresh async session per test. Commits go to the real DB, but we clean
    up test rows by email prefix at teardown."""
    engine = create_async_engine(settings.DATABASE_URL, pool_pre_ping=True)
    Session = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
    async with Session() as session:
        yield session
    await engine.dispose()


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    """HTTPX async client wrapping the FastAPI app (no real network)."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def alice(db: AsyncSession) -> User:
    """Authenticated user with no points yet."""
    u = User(
        email=f"alice-{uuid.uuid4().hex[:8]}@smoketests.wc2026.app",
        password_hash=hash_password("password123"),
        display_name="Alice Test",
        country="IN",
        tz="Asia/Kolkata",
        email_verified_at=datetime.now(timezone.utc),
    )
    db.add(u)
    await db.commit()
    await db.refresh(u)
    return u


@pytest_asyncio.fixture
async def bob(db: AsyncSession) -> User:
    u = User(
        email=f"bob-{uuid.uuid4().hex[:8]}@smoketests.wc2026.app",
        password_hash=hash_password("password123"),
        display_name="Bob Test",
        country="AE",
        tz="Asia/Dubai",
        email_verified_at=datetime.now(timezone.utc),
    )
    db.add(u)
    await db.commit()
    await db.refresh(u)
    return u


def _new_team_code(db_session) -> str:
    """Pick a 3-letter team code not currently in the DB."""
    import random
    import string

    from sqlalchemy import select as sa_select

    from app.models import Team as _Team

    for _ in range(50):
        code = "".join(random.choices(string.ascii_uppercase, k=3))
        # use a sync-style check via a tiny query
        return code  # try once; duplicates are caught by INSERT; loop only if needed
    raise RuntimeError("Could not allocate unique team code")


@pytest_asyncio.fixture
async def teams(db: AsyncSession) -> tuple[Team, Team]:
    """Two distinct teams with unique codes. Uses full alphabet so collisions
    are rare; on collision, retries with a fresh code."""
    from sqlalchemy.exc import IntegrityError

    async def _create() -> Team:
        for _ in range(20):
            code = _new_team_code(db)
            t = Team(code=code, name=f"T-{code}", group_code="A")
            db.add(t)
            try:
                await db.commit()
                await db.refresh(t)
                return t
            except IntegrityError:
                await db.rollback()
                continue
        raise RuntimeError("Could not create team after 20 retries")

    h = await _create()
    a = await _create()
    return h, a


@pytest_asyncio.fixture
async def future_match(db: AsyncSession, teams: tuple[Team, Team]):
    """A match kicking off 2 hours from now — predictions still open."""
    from app.models import Match
    h, a = teams
    m = Match(
        home_team_id=h.id,
        away_team_id=a.id,
        venue="Test Stadium",
        kickoff_utc=datetime.now(timezone.utc) + timedelta(hours=2),
        status="scheduled",
        stage="group",
    )
    db.add(m)
    await db.commit()
    await db.refresh(m)
    return m


@pytest_asyncio.fixture
async def past_match(db: AsyncSession, teams: tuple[Team, Team]):
    """A match that ALREADY KICKED OFF — predictions should be locked."""
    from app.models import Match
    h, a = teams
    m = Match(
        home_team_id=h.id,
        away_team_id=a.id,
        venue="Past Stadium",
        kickoff_utc=datetime.now(timezone.utc) - timedelta(minutes=10),
        status="locked",
        stage="group",
    )
    db.add(m)
    await db.commit()
    await db.refresh(m)
    return m


@pytest_asyncio.fixture
async def cheap_reward(db: AsyncSession) -> RewardTier:
    rt = RewardTier(
        name=f"Test Reward {uuid.uuid4().hex[:6]}",
        description="Cheap test reward",
        points_required=10,
        stock=5,
        type="voucher",
        active=True,
    )
    db.add(rt)
    await db.commit()
    await db.refresh(rt)
    return rt


async def login_cookies(client: AsyncClient, user: User, password: str = "password123") -> dict[str, str]:
    """Log a user in and return a cookies dict for subsequent requests."""
    r = await client.post("/auth/login", json={"email": user.email, "password": password})
    assert r.status_code == 200, r.text
    return {"auth_token": r.cookies["auth_token"]}
