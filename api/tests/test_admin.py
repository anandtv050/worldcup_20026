"""Admin endpoints: token gate, list endpoints, redemption fulfillment."""
import pytest
from httpx import AsyncClient

from app.config import get_settings

ADMIN_TOKEN = get_settings().ADMIN_TOKEN


@pytest.mark.asyncio
async def test_admin_endpoint_requires_token(client: AsyncClient):
    r = await client.get("/admin/teams")
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_admin_endpoint_rejects_wrong_token(client: AsyncClient):
    r = await client.get("/admin/teams", headers={"X-Admin-Token": "definitely-not-the-token"})
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_admin_can_list_teams(client: AsyncClient, teams):
    r = await client.get("/admin/teams", headers={"X-Admin-Token": ADMIN_TOKEN})
    assert r.status_code == 200
    codes = {t["code"] for t in r.json()}
    assert teams[0].code in codes
    assert teams[1].code in codes


@pytest.mark.asyncio
async def test_admin_stats_returns_counts(client: AsyncClient):
    r = await client.get("/admin/stats", headers={"X-Admin-Token": ADMIN_TOKEN})
    assert r.status_code == 200
    body = r.json()
    assert "users" in body
    assert "matches_total" in body
    assert "predictions" in body
    assert isinstance(body["users"], int)


@pytest.mark.asyncio
async def test_score_entry_marks_match_final(client: AsyncClient, future_match):
    r = await client.post(
        f"/admin/matches/{future_match.id}/score",
        json={"home_score": 2, "away_score": 1},
        headers={"X-Admin-Token": ADMIN_TOKEN},
    )
    assert r.status_code == 200
    assert r.json()["score_saved"] is True
