"""Auth: signup, login, /me, daily login bonus idempotency."""
import uuid
from httpx import AsyncClient

import pytest


@pytest.mark.asyncio
async def test_signup_creates_user_and_sets_cookie(client: AsyncClient):
    email = f"new-{uuid.uuid4().hex[:8]}@smoketests.wc2026.app"
    r = await client.post("/auth/signup", json={
        "email": email,
        "password": "supersecret",
        "display_name": "New User",
        "country": "IN",
        "tz": "Asia/Kolkata",
    })
    assert r.status_code == 201, r.text
    assert r.json()["email"] == email
    assert "auth_token" in r.cookies


@pytest.mark.asyncio
async def test_signup_rejects_duplicate_email(client: AsyncClient, alice):
    r = await client.post("/auth/signup", json={
        "email": alice.email,
        "password": "supersecret",
        "display_name": "Imposter",
    })
    assert r.status_code == 400
    assert "already registered" in r.json()["detail"].lower()


@pytest.mark.asyncio
async def test_login_with_wrong_password_fails(client: AsyncClient, alice):
    r = await client.post("/auth/login", json={"email": alice.email, "password": "WRONG"})
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_me_requires_auth(client: AsyncClient):
    r = await client.get("/auth/me")
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_me_returns_user_after_login(client: AsyncClient, alice):
    r = await client.post("/auth/login", json={"email": alice.email, "password": "password123"})
    assert r.status_code == 200
    me = await client.get("/auth/me", cookies={"auth_token": r.cookies["auth_token"]})
    assert me.status_code == 200
    assert me.json()["email"] == alice.email


@pytest.mark.asyncio
async def test_daily_login_bonus_is_idempotent(client: AsyncClient, alice):
    """Two /me calls on the same day should only award 1 point."""
    cookies = {"auth_token": (await client.post(
        "/auth/login", json={"email": alice.email, "password": "password123"}
    )).cookies["auth_token"]}

    first = await client.get("/auth/me", cookies=cookies)
    second = await client.get("/auth/me", cookies=cookies)
    assert first.status_code == 200
    assert second.status_code == 200
    # User started with 0 points. After first /me: 1 (daily login). After second: still 1.
    assert first.json()["total_points"] == 1
    assert second.json()["total_points"] == 1
