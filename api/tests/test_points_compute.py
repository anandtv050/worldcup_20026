"""
Points computation: scoring rules + idempotency.

The scoring is in worker/tasks.py; we test it directly using the sync engine
(it's a sync function — it's a Celery task that uses a sync session).
"""
from __future__ import annotations

import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import text

# Add worker/ to sys.path so we can import the task as a plain function
WORKER_DIR = Path(__file__).resolve().parent.parent.parent / "worker"
sys.path.insert(0, str(WORKER_DIR))

from db import SessionLocal as WorkerSession  # noqa: E402


def _alloc_team(db) -> int:
    """Insert a team with a random alphabetic code, retrying on collision."""
    import random
    import string
    from sqlalchemy.exc import IntegrityError

    for _ in range(20):
        code = "".join(random.choices(string.ascii_uppercase, k=3))
        try:
            tid = db.execute(
                text("INSERT INTO teams (code, name, group_code) VALUES (:c, :n, 'A') RETURNING id"),
                {"c": code, "n": f"T-{code}"},
            ).scalar_one()
            return tid
        except IntegrityError:
            db.rollback()
            continue
    raise RuntimeError("Could not allocate team after 20 retries")


def _make_match_with_predictions(home_score: int, away_score: int, picks: list[tuple[int, int]]):
    """Create a match + predictions, return (match_id, [pred_user_ids])."""
    with WorkerSession() as db:
        ht = _alloc_team(db)
        at = _alloc_team(db)
        # A match that has ended already (so we can compute points right away)
        kickoff = datetime.now(timezone.utc) - timedelta(hours=2)
        mid = db.execute(
            text(
                """
                INSERT INTO matches (home_team_id, away_team_id, kickoff_utc, status, stage, home_score, away_score)
                VALUES (:h, :a, :k, 'final', 'group', :hs, :as_)
                RETURNING id
                """
            ),
            {"h": ht, "a": at, "k": kickoff, "hs": home_score, "as_": away_score},
        ).scalar_one()
        # Create users + their predictions
        user_ids = []
        for ph, pa in picks:
            uid = db.execute(
                text(
                    """
                    INSERT INTO users (email, password_hash, display_name, tz, email_verified_at)
                    VALUES (:e, 'x', :n, 'UTC', now())
                    RETURNING id
                    """
                ),
                {"e": f"u-{uuid.uuid4().hex[:8]}@smoketests.wc2026.app", "n": f"U{ph}{pa}"},
            ).scalar_one()
            user_ids.append(uid)
            db.execute(
                text(
                    """
                    INSERT INTO predictions (user_id, match_id, predicted_home_score, predicted_away_score, confidence_pct)
                    VALUES (:u, :m, :ph, :pa, 50)
                    """
                ),
                {"u": uid, "m": mid, "ph": ph, "pa": pa},
            )
        db.commit()
        return mid, user_ids


def _user_total(uid: int) -> int:
    with WorkerSession() as db:
        return db.execute(text("SELECT total_points FROM users WHERE id = :u"), {"u": uid}).scalar_one()


def _ledger_rows(uid: int) -> list[dict]:
    with WorkerSession() as db:
        rows = db.execute(
            text("SELECT delta, reason FROM points_ledger WHERE user_id = :u ORDER BY id"),
            {"u": uid},
        ).all()
        return [{"delta": r[0], "reason": r[1]} for r in rows]


@pytest.mark.parametrize(
    "actual,pick,expected_pts",
    [
        ((1, 0), (1, 0), 10),   # exact score
        ((2, 1), (1, 0), 7),    # correct winner + same goal-diff
        ((2, 0), (1, 0), 5),    # correct winner only (different GD)
        ((1, 0), (0, 1), 0),    # wrong winner
        ((0, 0), (1, 1), 5),    # both teams predicted a draw (both winners null)
        ((1, 0), (0, 0), 0),    # predicted draw, actual win
    ],
)
def test_scoring_rules(actual, pick, expected_pts):
    from tasks import compute_points_for_match

    mid, [uid] = _make_match_with_predictions(actual[0], actual[1], [pick])
    result = compute_points_for_match(mid)
    assert result == {"awarded": 1 if expected_pts > 0 else 0, "predictions": 1, "match_id": mid}
    assert _user_total(uid) == expected_pts


def test_points_compute_is_idempotent():
    """Running the compute task twice must not double-credit."""
    from tasks import compute_points_for_match

    mid, [uid] = _make_match_with_predictions(2, 1, [(2, 1)])
    r1 = compute_points_for_match(mid)
    r2 = compute_points_for_match(mid)
    # First run awards exact-score 10 pts
    assert r1["awarded"] == 1
    # Second run sees points_computed_at and short-circuits
    assert r2 == {"already_done": True}
    # Ledger has exactly ONE row for this user with reason=prediction_win
    rows = _ledger_rows(uid)
    assert sum(1 for r in rows if r["reason"] == "prediction_win") == 1
    assert _user_total(uid) == 10


def test_streak_advances_on_win_and_resets_on_loss():
    from tasks import compute_points_for_match

    # First match: Alice picks 1-0, actual 1-0 -> win -> streak 1
    mid1, [uid1] = _make_match_with_predictions(1, 0, [(1, 0)])
    compute_points_for_match(mid1)
    with WorkerSession() as db:
        streak = db.execute(text("SELECT current_streak FROM users WHERE id = :u"), {"u": uid1}).scalar_one()
        assert streak == 1

    # Bob: picks 0-2, actual 1-0 -> wrong -> streak stays 0
    mid2, [uid2] = _make_match_with_predictions(1, 0, [(0, 2)])
    compute_points_for_match(mid2)
    with WorkerSession() as db:
        streak = db.execute(text("SELECT current_streak FROM users WHERE id = :u"), {"u": uid2}).scalar_one()
        assert streak == 0


def test_hot_take_resolve_awards_only_correct_picks():
    """Resolved YES → users who picked yes get points, no-pickers get 0."""
    from tasks import compute_points_for_match, resolve_hot_take
    import uuid
    from sqlalchemy import text

    mid, [uid1, uid2] = _make_match_with_predictions(1, 0, [(0, 0), (0, 0)])
    compute_points_for_match(mid)
    before1, before2 = _user_total(uid1), _user_total(uid2)

    with WorkerSession() as db:
        opens = datetime.now(timezone.utc) - timedelta(hours=3)
        closes = datetime.now(timezone.utc) - timedelta(hours=1)
        ht_id = db.execute(
            text(
                """
                INSERT INTO hot_takes (match_id, prompt_text, resolution_type, opens_at_utc, closes_at_utc, points_if_correct)
                VALUES (:m, :p, 'yes_no', :o, :c, 20)
                RETURNING id
                """
            ),
            {"m": mid, "p": "test prompt", "o": opens, "c": closes},
        ).scalar_one()
        db.execute(
            text(
                "INSERT INTO hot_take_picks (user_id, hot_take_id, user_answer) VALUES (:u, :h, 'yes')"
            ),
            {"u": uid1, "h": ht_id},
        )
        db.execute(
            text(
                "INSERT INTO hot_take_picks (user_id, hot_take_id, user_answer) VALUES (:u, :h, 'no')"
            ),
            {"u": uid2, "h": ht_id},
        )
        db.commit()

    resolve_hot_take(ht_id, "yes")
    after1, after2 = _user_total(uid1), _user_total(uid2)
    assert after1 == before1 + 20
    assert after2 == before2  # user picked NO, lost the hot take
