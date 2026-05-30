"""Share router: prediction / level-up / streak endpoints + auth + local file serving."""
import pytest
from httpx import AsyncClient

from tests.conftest import login_cookies


@pytest.mark.asyncio
async def test_share_prediction_requires_auth(client: AsyncClient, future_match):
    r = await client.post(f"/share/prediction/{future_match.id}", json={"platform": "whatsapp"})
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_share_prediction_404_without_prediction(client: AsyncClient, alice, future_match):
    """Alice has no prediction yet — share endpoint should 404."""
    cookies = await login_cookies(client, alice)
    r = await client.post(
        f"/share/prediction/{future_match.id}",
        json={"platform": "whatsapp"},
        cookies=cookies,
    )
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_share_prediction_returns_url_after_predict(client: AsyncClient, alice, future_match):
    cookies = await login_cookies(client, alice)
    # Make a prediction first
    r1 = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": 2, "predicted_away_score": 1, "confidence_pct": 75},
        cookies=cookies,
    )
    assert r1.status_code == 201
    # Now share
    r2 = await client.post(
        f"/share/prediction/{future_match.id}",
        json={"platform": "whatsapp"},
        cookies=cookies,
    )
    assert r2.status_code == 200
    body = r2.json()
    assert body["url"].endswith(".png")
    assert body["filename"].startswith("pred-")


@pytest.mark.asyncio
async def test_share_level_up_returns_url(client: AsyncClient, alice):
    cookies = await login_cookies(client, alice)
    r = await client.post("/share/level-up", json={"platform": "copy"}, cookies=cookies)
    assert r.status_code == 200
    assert r.json()["url"].endswith(".png")


@pytest.mark.asyncio
async def test_share_streak_404_when_no_streak(client: AsyncClient, alice):
    cookies = await login_cookies(client, alice)
    r = await client.post("/share/streak", json={"platform": "copy"}, cookies=cookies)
    assert r.status_code == 400
    assert "no streak" in r.json()["detail"].lower()


@pytest.mark.asyncio
async def test_share_streak_works_with_streak(client: AsyncClient, alice, db):
    alice.current_streak = 5
    db.add(alice)
    await db.commit()
    cookies = await login_cookies(client, alice)
    r = await client.post("/share/streak", json={"platform": "twitter"}, cookies=cookies)
    assert r.status_code == 200
    body = r.json()
    assert body["url"].endswith(".png")
    assert "streak-" in body["filename"]


@pytest.mark.asyncio
async def test_serve_local_card_rejects_path_traversal(client: AsyncClient):
    r = await client.get("/share-cards/..%2F..%2Fetc%2Fpasswd")
    # Either explicitly rejected as bad filename, or 404 (filename doesn't exist).
    # The important thing: NOT a 200 with file contents.
    assert r.status_code in (400, 404)
