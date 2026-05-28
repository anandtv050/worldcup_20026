"""
Pull World Cup 2026 fixtures from football-data.org.

Free-tier limits: 10 requests/minute, ~10 calls/day for some endpoints.
We only need ONE call per day to fetch the full WC competition schedule —
well within free tier.

Run from worker/:
  python fixture_importer.py            # imports all WC2026 matches
  python fixture_importer.py --dry-run  # just prints what would change

Schedule via Celery beat by adding to celery_app.beat_schedule:
  "fixture-import-daily": {
      "task": "tasks.import_wc_fixtures",
      "schedule": crontab(hour=4, minute=0),  # 04:00 UTC daily
  }

The task is exposed in tasks.py as `import_wc_fixtures`.

Graceful behavior:
 - No FOOTBALL_DATA_API_KEY set -> prints warning, exits 0 (no error).
 - Team name not in DB -> logs and skips that match (doesn't crash whole run).
 - Rate-limited (429) -> retry once with backoff then bail.
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
import time
from datetime import datetime

import httpx
from sqlalchemy import text

try:
    from db import SessionLocal  # when run from worker/
except ModuleNotFoundError:
    # When imported from api/ (tasks.py uses it too), fall back
    sys.path.insert(0, os.path.dirname(__file__))
    from db import SessionLocal  # type: ignore

API_BASE = "https://api.football-data.org/v4"
COMP = os.environ.get("FOOTBALL_DATA_COMPETITION", "WC")
API_KEY = os.environ.get("FOOTBALL_DATA_API_KEY", "")

log = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


# Map of common name variations football-data uses -> our 3-letter team codes.
# Add to this when import logs an "unmatched team" warning.
NAME_TO_CODE: dict[str, str] = {
    "Argentina": "ARG", "France": "FRA", "Brazil": "BRA", "England": "ENG",
    "Spain": "ESP", "Germany": "GER", "Portugal": "POR", "Belgium": "BEL",
    "Netherlands": "NED", "Croatia": "CRO", "Italy": "ITA", "Switzerland": "SUI",
    "Japan": "JPN", "Korea Republic": "KOR", "South Korea": "KOR",
    "Australia": "AUS", "Saudi Arabia": "KSA",
    "Morocco": "MAR", "Senegal": "SEN", "Egypt": "EGY", "Nigeria": "NGA",
    "Colombia": "COL", "Uruguay": "URU", "Ecuador": "ECU", "Paraguay": "PAR",
    "Denmark": "DEN", "Sweden": "SWE", "Austria": "AUT", "Poland": "POL",
    "Türkiye": "TUR", "Turkey": "TUR", "Ukraine": "UKR", "Wales": "WAL",
    "Iran": "IRN", "Iran, Islamic Republic of": "IRN",
    "Cameroon": "CMR", "Côte d'Ivoire": "CIV", "Ivory Coast": "CIV",
    "Tunisia": "TUN", "Ghana": "GHA",
    "Costa Rica": "CRC", "Panama": "PAN", "Jamaica": "JAM", "Honduras": "HON",
    "Qatar": "QAT", "Uzbekistan": "UZB", "Jordan": "JOR",
    "United Arab Emirates": "UAE", "UAE": "UAE",
    "Mexico": "MEX", "Canada": "CAN", "United States": "USA", "USA": "USA",
    "New Zealand": "NZL",
}


def import_fixtures(dry_run: bool = False) -> dict:
    if not API_KEY:
        log.warning("FOOTBALL_DATA_API_KEY not set; skipping fixture import (this is OK in dev)")
        return {"skipped": True, "reason": "no_api_key"}

    with httpx.Client(timeout=20, headers={"X-Auth-Token": API_KEY}) as client:
        for attempt in (1, 2):
            r = client.get(f"{API_BASE}/competitions/{COMP}/matches")
            if r.status_code == 429:
                log.warning("rate-limited; sleeping 65s (attempt %d)", attempt)
                if attempt == 2:
                    return {"skipped": True, "reason": "rate_limited"}
                time.sleep(65)
                continue
            r.raise_for_status()
            data = r.json()
            break

    matches = data.get("matches", [])
    log.info("fetched %d matches from football-data", len(matches))

    inserted = updated = skipped = 0
    unmatched: list[str] = []

    with SessionLocal() as db:
        # Pre-fetch our team code -> id map
        rows = db.execute(text("SELECT id, code FROM teams")).all()
        code_to_id = {r.code: r.id for r in rows}

        for m in matches:
            ext_id = str(m.get("id"))
            home_name = m.get("homeTeam", {}).get("name") or ""
            away_name = m.get("awayTeam", {}).get("name") or ""
            kickoff = m.get("utcDate")
            stage_raw = (m.get("stage") or "GROUP_STAGE").upper()
            stage = {
                "GROUP_STAGE": "group",
                "LAST_16": "r16",
                "QUARTER_FINALS": "qf",
                "SEMI_FINALS": "sf",
                "FINAL": "final",
                "THIRD_PLACE": "final",
            }.get(stage_raw, "group")
            venue = (m.get("venue") or {}).get("name") if isinstance(m.get("venue"), dict) else m.get("venue")

            home_code = NAME_TO_CODE.get(home_name)
            away_code = NAME_TO_CODE.get(away_name)
            if not home_code or not away_code:
                unmatched.append(f"{home_name} vs {away_name}")
                skipped += 1
                continue
            if home_code not in code_to_id or away_code not in code_to_id:
                unmatched.append(f"{home_code} or {away_code} not in DB")
                skipped += 1
                continue

            existing = db.execute(
                text("SELECT id, status FROM matches WHERE fifa_match_id = :eid"),
                {"eid": ext_id},
            ).first()

            kickoff_dt = datetime.fromisoformat(kickoff.replace("Z", "+00:00"))
            home_id, away_id = code_to_id[home_code], code_to_id[away_code]

            if existing:
                # Update kickoff/status but don't overwrite a match we've already locked/scored
                if existing.status in ("scheduled",):
                    db.execute(
                        text(
                            "UPDATE matches SET kickoff_utc=:k, stage=:s, venue=:v WHERE id=:id"
                        ),
                        {"k": kickoff_dt, "s": stage, "v": venue, "id": existing.id},
                    )
                    updated += 1
            else:
                if not dry_run:
                    db.execute(
                        text(
                            """
                            INSERT INTO matches (fifa_match_id, home_team_id, away_team_id, venue,
                                                 kickoff_utc, status, stage)
                            VALUES (:eid, :h, :a, :v, :k, 'scheduled', :s)
                            """
                        ),
                        {"eid": ext_id, "h": home_id, "a": away_id, "v": venue, "k": kickoff_dt, "s": stage},
                    )
                inserted += 1

        if not dry_run:
            db.commit()

    result = {"inserted": inserted, "updated": updated, "skipped": skipped, "unmatched": unmatched[:20]}
    log.info("done: %s", result)
    return result


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args()
    r = import_fixtures(dry_run=args.dry_run)
    print(r)


if __name__ == "__main__":
    main()
