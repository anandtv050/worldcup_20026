"""Reward redemption: atomicity, point deduction, stock decrement."""
import pytest
from httpx import AsyncClient
from sqlalchemy import select

from tests.conftest import login_cookies
from app.models import RewardTier, User


@pytest.mark.asyncio
async def test_cannot_redeem_without_enough_points(client: AsyncClient, alice, cheap_reward):
    """Alice has 0 points. cheap_reward costs 10. Should 402."""
    cookies = await login_cookies(client, alice)
    r = await client.post("/rewards/redeem", json={"reward_tier_id": cheap_reward.id}, cookies=cookies)
    assert r.status_code == 402  # Payment Required
    assert "not enough" in r.json()["detail"].lower()


@pytest.mark.asyncio
async def test_redeem_deducts_points_atomically(client: AsyncClient, alice, db, cheap_reward):
    """Give Alice enough points, redeem, verify points dropped + redemption created."""
    # Bump Alice's points directly
    alice.total_points = 50
    db.add(alice)
    await db.commit()

    cookies = await login_cookies(client, alice)
    r = await client.post("/rewards/redeem", json={"reward_tier_id": cheap_reward.id}, cookies=cookies)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["points_spent"] == 10
    assert body["status"] == "pending"

    # Refresh objects from DB so we see the update written by the API request,
    # not our session's identity-map cached copy.
    await db.refresh(alice)
    await db.refresh(cheap_reward)
    assert alice.total_points == 40  # 50 - 10
    assert cheap_reward.stock == 4   # was 5, now 4


@pytest.mark.asyncio
async def test_redeem_out_of_stock(client: AsyncClient, alice, db, cheap_reward):
    """Set stock to 0, expect 409."""
    cheap_reward.stock = 0
    db.add(cheap_reward)
    alice.total_points = 50
    db.add(alice)
    await db.commit()

    cookies = await login_cookies(client, alice)
    r = await client.post("/rewards/redeem", json={"reward_tier_id": cheap_reward.id}, cookies=cookies)
    assert r.status_code == 409
    assert "out of stock" in r.json()["detail"].lower()


@pytest.mark.asyncio
async def test_redemption_requires_auth(client: AsyncClient, cheap_reward):
    r = await client.post("/rewards/redeem", json={"reward_tier_id": cheap_reward.id})
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_reward_tiers_list_is_public(client: AsyncClient, cheap_reward):
    r = await client.get("/rewards/tiers")
    assert r.status_code == 200
    assert isinstance(r.json(), list)
    assert any(t["id"] == cheap_reward.id for t in r.json())
