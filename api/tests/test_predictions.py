"""Predictions: lock enforcement, update semantics, server-side validation."""
import pytest
from httpx import AsyncClient

from tests.conftest import login_cookies


@pytest.mark.asyncio
async def test_submit_prediction_before_kickoff(client: AsyncClient, alice, future_match):
    cookies = await login_cookies(client, alice)
    r = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": 2, "predicted_away_score": 1, "confidence_pct": 75},
        cookies=cookies,
    )
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["predicted_home_score"] == 2
    assert p["predicted_away_score"] == 1
    assert p["confidence_pct"] == 75


@pytest.mark.asyncio
async def test_prediction_after_kickoff_is_403(client: AsyncClient, alice, past_match):
    """Server clock is source of truth — client can't sneak a prediction in."""
    cookies = await login_cookies(client, alice)
    r = await client.post(
        f"/predictions/match/{past_match.id}",
        json={"predicted_home_score": 0, "predicted_away_score": 0, "confidence_pct": 50},
        cookies=cookies,
    )
    assert r.status_code == 403
    assert "locked" in r.json()["detail"].lower()


@pytest.mark.asyncio
async def test_resubmit_updates_existing_prediction(client: AsyncClient, alice, future_match):
    """Re-submitting must UPDATE (not 409) — users change their mind."""
    cookies = await login_cookies(client, alice)
    r1 = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": 1, "predicted_away_score": 0, "confidence_pct": 50},
        cookies=cookies,
    )
    assert r1.status_code == 201
    pred_id = r1.json()["id"]

    r2 = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": 3, "predicted_away_score": 2, "confidence_pct": 95},
        cookies=cookies,
    )
    assert r2.status_code == 201
    assert r2.json()["id"] == pred_id  # same row, updated
    assert r2.json()["predicted_home_score"] == 3
    assert r2.json()["confidence_pct"] == 95


@pytest.mark.asyncio
async def test_negative_score_rejected(client: AsyncClient, alice, future_match):
    cookies = await login_cookies(client, alice)
    r = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": -1, "predicted_away_score": 0, "confidence_pct": 50},
        cookies=cookies,
    )
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_huge_score_rejected(client: AsyncClient, alice, future_match):
    cookies = await login_cookies(client, alice)
    r = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": 100, "predicted_away_score": 0, "confidence_pct": 50},
        cookies=cookies,
    )
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_prediction_requires_auth(client: AsyncClient, future_match):
    r = await client.post(
        f"/predictions/match/{future_match.id}",
        json={"predicted_home_score": 1, "predicted_away_score": 0, "confidence_pct": 50},
    )
    assert r.status_code == 401
