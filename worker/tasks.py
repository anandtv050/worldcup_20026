"""
Background tasks. Each task takes minimal args (an id) and is idempotent.

Idempotency strategy: every points award also writes a points_ledger row with
UNIQUE(user_id, reason, ref_table, ref_id). Reruns are safe — the second insert
hits the unique constraint and is skipped.
"""
import logging
import os
from datetime import datetime, timezone

import redis
from sqlalchemy import text

from celery_app import celery_app
from db import SessionLocal

log = logging.getLogger(__name__)

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
r_sync = redis.from_url(REDIS_URL, decode_responses=True)


def _redis_pipeline_safe():
    """Return a pipeline-like context. If Redis is down, returns a no-op stub
    so points-compute doesn't fail when Memurai/Redis isn't running locally.
    Postgres remains the source of truth — Redis can be rebuilt with
    rebuild_overall_leaderboard / rebuild_country_leaderboards."""
    try:
        r_sync.ping()
        return r_sync.pipeline()
    except (redis.ConnectionError, redis.TimeoutError) as e:
        log.warning("Redis unavailable (%s) - skipping leaderboard update", e)

        class _NoopPipe:
            def zadd(self, *a, **k): return self
            def zincrby(self, *a, **k): return self
            def delete(self, *a, **k): return self
            def execute(self): return []

        return _NoopPipe()


@celery_app.task(name="tasks.lock_kickoff_matches")
def lock_kickoff_matches() -> int:
    """Flip status to 'locked' for any scheduled match whose kickoff <= now."""
    with SessionLocal() as db:
        result = db.execute(
            text(
                """
                UPDATE matches
                   SET status = 'locked'
                 WHERE status = 'scheduled'
                   AND kickoff_utc <= now()
                RETURNING id
                """
            )
        )
        ids = [row[0] for row in result]
        db.commit()
        if ids:
            log.info("locked %d match(es): %s", len(ids), ids)
        return len(ids)


def _winner_team_id_from_score(match_row, home: int, away: int) -> int | None:
    if home > away:
        return match_row["home_team_id"]
    if away > home:
        return match_row["away_team_id"]
    return None


@celery_app.task(name="tasks.compute_points_for_match", bind=True, max_retries=3)
def compute_points_for_match(self, match_id: int) -> dict:
    """
    Award points to every user who predicted this match.
    Scoring:
      - Exact score   → 10 pts
      - Correct winner + GD → 7 pts
      - Correct winner only → 5 pts
      - Otherwise → 0 pts

    Updates: points_ledger (idempotent), users.total_points, users.xp,
    users.level, users.current_streak/best_streak, Redis leaderboards.
    """
    with SessionLocal() as db:
        match = db.execute(
            text(
                """
                SELECT id, home_team_id, away_team_id, home_score, away_score, status, points_computed_at
                  FROM matches WHERE id = :id
                """
            ),
            {"id": match_id},
        ).mappings().first()
        if not match:
            return {"error": "match_not_found"}
        if match["home_score"] is None or match["away_score"] is None:
            return {"error": "no_score_yet"}
        if match["points_computed_at"] is not None:
            return {"already_done": True}

        actual_winner = _winner_team_id_from_score(match, match["home_score"], match["away_score"])
        preds = db.execute(
            text(
                """
                SELECT id, user_id, predicted_home_score, predicted_away_score
                  FROM predictions WHERE match_id = :m
                """
            ),
            {"m": match_id},
        ).mappings().all()

        awarded = 0
        for p in preds:
            ph, pa = p["predicted_home_score"], p["predicted_away_score"]
            # Text-only predictions (no parseable score) earn 0 in score-mode.
            if ph is None or pa is None:
                db.execute(
                    text("UPDATE predictions SET points_awarded = 0 WHERE id = :id"),
                    {"id": p["id"]},
                )
                continue
            pred_winner = _winner_team_id_from_score(match, ph, pa)
            actual_gd = match["home_score"] - match["away_score"]
            pred_gd = ph - pa

            if ph == match["home_score"] and pa == match["away_score"]:
                pts = 10
            elif pred_winner == actual_winner and pred_winner is not None and pred_gd == actual_gd:
                pts = 7
            elif pred_winner == actual_winner and pred_winner is not None:
                pts = 5
            elif pred_winner is None and actual_winner is None:
                pts = 5
            else:
                pts = 0

            # Update prediction row with awarded points (idempotency check)
            db.execute(
                text("UPDATE predictions SET points_awarded = :pts WHERE id = :id"),
                {"pts": pts, "id": p["id"]},
            )

            if pts > 0:
                # Ledger insert — ON CONFLICT DO NOTHING for idempotency
                inserted = db.execute(
                    text(
                        """
                        INSERT INTO points_ledger (user_id, delta, reason, ref_table, ref_id, note)
                        VALUES (:u, :d, 'prediction_win', 'matches', :m, NULL)
                        ON CONFLICT ON CONSTRAINT uq_ledger_idempotency DO NOTHING
                        RETURNING id
                        """
                    ),
                    {"u": p["user_id"], "d": pts, "m": match_id},
                ).first()
                if inserted:
                    db.execute(
                        text(
                            """
                            UPDATE users
                               SET total_points = total_points + :d,
                                   xp = xp + :d,
                                   current_streak = current_streak + 1,
                                   best_streak = GREATEST(best_streak, current_streak + 1)
                             WHERE id = :u
                            """
                        ),
                        {"d": pts, "u": p["user_id"]},
                    )
                    awarded += 1
            else:
                # Wrong prediction breaks streak
                db.execute(
                    text("UPDATE users SET current_streak = 0 WHERE id = :u"),
                    {"u": p["user_id"]},
                )

        # Update level for each affected user (cheap lookup)
        db.execute(
            text(
                """
                UPDATE users u
                   SET level = COALESCE((
                        SELECT MAX(level) FROM xp_levels x WHERE x.xp_required <= u.xp
                   ), 1)
                 WHERE id IN (SELECT user_id FROM predictions WHERE match_id = :m)
                """
            ),
            {"m": match_id},
        )

        db.execute(
            text("UPDATE matches SET points_computed_at = now(), status = 'final' WHERE id = :id"),
            {"id": match_id},
        )
        db.commit()

        # Rebuild Redis leaderboards for affected users
        affected = db.execute(
            text(
                """
                SELECT u.id, u.total_points, u.country
                  FROM users u
                  JOIN predictions p ON p.user_id = u.id
                 WHERE p.match_id = :m
                """
            ),
            {"m": match_id},
        ).mappings().all()
        pipe = _redis_pipeline_safe()
        for u in affected:
            pipe.zadd("leaderboard:overall", {str(u["id"]): u["total_points"]})
            if u["country"]:
                pipe.zadd(f"leaderboard:country:{u['country']}", {str(u["id"]): u["total_points"]})
            today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            pipe.zincrby(f"leaderboard:daily:{today}", 0, str(u["id"]))
        pipe.execute()

        return {"awarded": awarded, "predictions": len(preds), "match_id": match_id}


@celery_app.task(name="tasks.resolve_hot_take")
def resolve_hot_take(hot_take_id: int, resolved_value: str) -> dict:
    """Award points to all picks whose user_answer matches resolved_value. Idempotent via ledger uq."""
    with SessionLocal() as db:
        take = db.execute(
            text("SELECT id, points_if_correct, resolved_at FROM hot_takes WHERE id = :id"),
            {"id": hot_take_id},
        ).mappings().first()
        if not take:
            return {"error": "not_found"}
        if take["resolved_at"]:
            return {"already_done": True}

        db.execute(
            text(
                "UPDATE hot_takes SET resolved_value = :v, resolved_at = now() WHERE id = :id"
            ),
            {"v": resolved_value, "id": hot_take_id},
        )

        picks = db.execute(
            text(
                "SELECT id, user_id, user_answer FROM hot_take_picks WHERE hot_take_id = :id"
            ),
            {"id": hot_take_id},
        ).mappings().all()

        awarded = 0
        for pk in picks:
            if pk["user_answer"].strip().lower() == resolved_value.strip().lower():
                pts = int(take["points_if_correct"])
                db.execute(
                    text("UPDATE hot_take_picks SET points_awarded = :p WHERE id = :id"),
                    {"p": pts, "id": pk["id"]},
                )
                inserted = db.execute(
                    text(
                        """
                        INSERT INTO points_ledger (user_id, delta, reason, ref_table, ref_id)
                        VALUES (:u, :d, 'hot_take_win', 'hot_takes', :h)
                        ON CONFLICT ON CONSTRAINT uq_ledger_idempotency DO NOTHING
                        RETURNING id
                        """
                    ),
                    {"u": pk["user_id"], "d": pts, "h": hot_take_id},
                ).first()
                if inserted:
                    db.execute(
                        text(
                            "UPDATE users SET total_points = total_points + :d, xp = xp + :d WHERE id = :u"
                        ),
                        {"d": pts, "u": pk["user_id"]},
                    )
                    awarded += 1
            else:
                db.execute(
                    text("UPDATE hot_take_picks SET points_awarded = 0 WHERE id = :id"),
                    {"id": pk["id"]},
                )

        db.commit()

        # Update Redis leaderboards for affected users
        affected = db.execute(
            text(
                """
                SELECT u.id, u.total_points, u.country
                  FROM users u
                  JOIN hot_take_picks p ON p.user_id = u.id
                 WHERE p.hot_take_id = :h
                """
            ),
            {"h": hot_take_id},
        ).mappings().all()
        pipe = _redis_pipeline_safe()
        for u in affected:
            pipe.zadd("leaderboard:overall", {str(u["id"]): u["total_points"]})
            if u["country"]:
                pipe.zadd(f"leaderboard:country:{u['country']}", {str(u["id"]): u["total_points"]})
        pipe.execute()

        return {"awarded": awarded, "picks": len(picks)}


@celery_app.task(name="tasks.rebuild_country_leaderboards")
def rebuild_country_leaderboards() -> dict:
    """Full rebuild of country leaderboards from Postgres. Cheap enough every 5 min."""
    with SessionLocal() as db:
        rows = db.execute(
            text(
                "SELECT id, country, total_points FROM users WHERE total_points > 0 AND country IS NOT NULL"
            )
        ).mappings().all()
        countries: dict[str, dict[str, int]] = {}
        for row in rows:
            countries.setdefault(row["country"], {})[str(row["id"])] = row["total_points"]
        pipe = _redis_pipeline_safe()
        for country, members in countries.items():
            key = f"leaderboard:country:{country}"
            pipe.delete(key)
            if members:
                pipe.zadd(key, members)
        pipe.execute()
        return {"countries": len(countries), "users": len(rows)}


@celery_app.task(name="tasks.rebuild_overall_leaderboard")
def rebuild_overall_leaderboard() -> dict:
    """Cold-start utility — repopulates leaderboard:overall from scratch."""
    with SessionLocal() as db:
        rows = db.execute(
            text("SELECT id, total_points FROM users WHERE total_points > 0")
        ).mappings().all()
        pipe = _redis_pipeline_safe()
        pipe.delete("leaderboard:overall")
        if rows:
            pipe.zadd("leaderboard:overall", {str(r["id"]): r["total_points"] for r in rows})
        pipe.execute()
        return {"users": len(rows)}


@celery_app.task(name="tasks.send_pre_match_reminders")
def send_pre_match_reminders() -> dict:
    """Stub for now — would send email/push to users who haven't predicted T-30m matches."""
    # Implementation deferred — see plan section "Audience capture"
    return {"sent": 0}


@celery_app.task(name="tasks.import_wc_fixtures")
def import_wc_fixtures() -> dict:
    """Pull WC2026 fixtures from football-data.org. Safe when no API key (no-op)."""
    from fixture_importer import import_fixtures
    return import_fixtures(dry_run=False)


# Streak milestones: hit a streak of N, get bonus pts. Idempotent via ledger uq.
STREAK_BONUSES = {3: 5, 5: 15, 10: 50, 20: 200}


@celery_app.task(name="tasks.award_streak_milestones")
def award_streak_milestones(user_id: int) -> dict:
    """Called after compute_points_for_match for each user whose streak ticked up.
    Awards a one-time bonus per milestone via ON CONFLICT DO NOTHING.
    """
    with SessionLocal() as db:
        row = db.execute(
            text("SELECT current_streak FROM users WHERE id = :u"),
            {"u": user_id},
        ).first()
        if not row:
            return {"error": "no_user"}
        streak = row[0]
        awarded: list[int] = []
        for milestone, bonus in STREAK_BONUSES.items():
            if streak < milestone:
                continue
            inserted = db.execute(
                text(
                    """
                    INSERT INTO points_ledger (user_id, delta, reason, ref_table, ref_id, note)
                    VALUES (:u, :d, 'streak_bonus', 'streak_milestone', :m, :note)
                    ON CONFLICT ON CONSTRAINT uq_ledger_idempotency DO NOTHING
                    RETURNING id
                    """
                ),
                {"u": user_id, "d": bonus, "m": milestone, "note": f"{milestone}-streak"},
            ).first()
            if inserted:
                db.execute(
                    text("UPDATE users SET total_points = total_points + :d, xp = xp + :d WHERE id = :u"),
                    {"d": bonus, "u": user_id},
                )
                awarded.append(bonus)
        db.commit()
    return {"awarded": awarded, "streak": streak}


@celery_app.task(name="tasks.award_daily_login")
def award_daily_login(user_id: int, today_yyyymmdd: str) -> dict:
    """Award 1 point per day, idempotent by date.
    Called by API on /auth/me first call of the day, or by a scheduled job.
    """
    with SessionLocal() as db:
        inserted = db.execute(
            text(
                """
                INSERT INTO points_ledger (user_id, delta, reason, ref_table, ref_id, note)
                VALUES (:u, 1, 'daily_login', 'date', :d, :n)
                ON CONFLICT ON CONSTRAINT uq_ledger_idempotency DO NOTHING
                RETURNING id
                """
            ),
            {"u": user_id, "d": _date_to_int(today_yyyymmdd), "n": today_yyyymmdd},
        ).first()
        if inserted:
            db.execute(
                text("UPDATE users SET total_points = total_points + 1, xp = xp + 1 WHERE id = :u"),
                {"u": user_id},
            )
            db.commit()
            return {"awarded": True}
        db.commit()
        return {"awarded": False, "reason": "already_awarded_today"}


def _date_to_int(yyyymmdd: str) -> int:
    """Pack a date as a 32-bit-safe int for the ref_id column (BIGINT)."""
    return int(yyyymmdd.replace("-", ""))
