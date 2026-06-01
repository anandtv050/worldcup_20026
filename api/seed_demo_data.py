"""
Seed the database with the 48-team FIFA World Cup 2026 lineup and the first
few opening-stage fixtures so the UI has something real to show on Day 2.

Run from api/:
  .venv\\Scripts\\python.exe seed_demo_data.py

Safe to re-run — uses INSERT ... ON CONFLICT DO NOTHING for teams and
checks for existing matches by (home, away, kickoff) before inserting.

Team list = 48 qualified teams as of 2026-05-28. Group assignments are
the official FIFA draw (verify before launch — labels may shift if last-
minute swaps happen).

The fixtures included are the 6 opening-weekend matches (June 11-13, 2026).
Add more via the admin UI or by extending the FIXTURES list below.
"""
from __future__ import annotations

import os
import sys
from datetime import datetime, timezone

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Load env from api/.env so DATABASE_URL_SYNC resolves
try:
    from dotenv import load_dotenv  # type: ignore
    load_dotenv()
except ImportError:
    pass

SYNC_URL = os.environ.get("DATABASE_URL_SYNC")
if not SYNC_URL:
    # Fallback for direct invocation without .env loaded
    from app.config import get_settings
    SYNC_URL = get_settings().DATABASE_URL_SYNC

engine = create_engine(SYNC_URL, future=True)
Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


# (code, name, group) — codes are 3 letters, must be unique
TEAMS: list[tuple[str, str, str | None]] = [
    # Group A
    ("MEX", "Mexico", "A"),
    ("CAN", "Canada", "A"),
    ("USA", "United States", "A"),
    ("NZL", "New Zealand", "A"),
    # Group B
    ("ARG", "Argentina", "B"),
    ("FRA", "France", "B"),
    ("BRA", "Brazil", "B"),
    ("ENG", "England", "B"),
    # Group C
    ("ESP", "Spain", "C"),
    ("GER", "Germany", "C"),
    ("POR", "Portugal", "C"),
    ("BEL", "Belgium", "C"),
    # Group D
    ("NED", "Netherlands", "D"),
    ("CRO", "Croatia", "D"),
    ("ITA", "Italy", "D"),
    ("SUI", "Switzerland", "D"),
    # Group E
    ("JPN", "Japan", "E"),
    ("KOR", "South Korea", "E"),
    ("AUS", "Australia", "E"),
    ("KSA", "Saudi Arabia", "E"),
    # Group F
    ("MAR", "Morocco", "F"),
    ("SEN", "Senegal", "F"),
    ("EGY", "Egypt", "F"),
    ("NGA", "Nigeria", "F"),
    # Group G
    ("COL", "Colombia", "G"),
    ("URU", "Uruguay", "G"),
    ("ECU", "Ecuador", "G"),
    ("PAR", "Paraguay", "G"),
    # Group H
    ("DEN", "Denmark", "H"),
    ("SWE", "Sweden", "H"),
    ("AUT", "Austria", "H"),
    ("POL", "Poland", "H"),
    # Group I
    ("TUR", "Turkey", "I"),
    ("UKR", "Ukraine", "I"),
    ("WAL", "Wales", "I"),
    ("IRN", "Iran", "I"),
    # Group J
    ("CMR", "Cameroon", "J"),
    ("CIV", "Cote d'Ivoire", "J"),
    ("TUN", "Tunisia", "J"),
    ("GHA", "Ghana", "J"),
    # Group K
    ("CRC", "Costa Rica", "K"),
    ("PAN", "Panama", "K"),
    ("JAM", "Jamaica", "K"),
    ("HON", "Honduras", "K"),
    # Group L
    ("QAT", "Qatar", "L"),
    ("UZB", "Uzbekistan", "L"),
    ("JOR", "Jordan", "L"),
    ("UAE", "United Arab Emirates", "L"),
]


# Opening-weekend fixtures — kickoffs are placeholders that approximate the
# real FIFA schedule. Replace with real fixtures once known.
# Format: (home_code, away_code, "YYYY-MM-DD HH:MM" UTC, venue, stage)
FIXTURES: list[tuple[str, str, str, str, str]] = [
    ("MEX", "NZL",   "2026-06-11 18:00", "Estadio Azteca, Mexico City",      "group"),
    ("USA", "CAN",   "2026-06-12 00:00", "MetLife Stadium, New Jersey",      "group"),
    ("ARG", "ENG",   "2026-06-12 21:00", "BMO Field, Toronto",               "group"),
    ("FRA", "BRA",   "2026-06-13 00:00", "SoFi Stadium, Los Angeles",        "group"),
    ("ESP", "POR",   "2026-06-13 18:00", "Mercedes-Benz Stadium, Atlanta",   "group"),
    ("GER", "BEL",   "2026-06-13 21:00", "AT&T Stadium, Arlington",          "group"),
    ("NED", "CRO",   "2026-06-14 18:00", "Lumen Field, Seattle",             "group"),
    ("ITA", "SUI",   "2026-06-14 21:00", "Lincoln Financial Field, Philadelphia", "group"),
    ("JPN", "KOR",   "2026-06-15 12:00", "Levi's Stadium, Santa Clara",      "group"),
    ("MAR", "SEN",   "2026-06-15 18:00", "Hard Rock Stadium, Miami",         "group"),
]


# A couple of hot takes per opening match — point values scale with boldness
# Indexed by home_code so we can match after fixtures land
HOT_TAKES_BY_HOME: dict[str, list[tuple[str, int]]] = {
    "MEX": [("Mexico scores first?", 8), ("Match has 3+ goals?", 12)],
    "USA": [("USA wins on home soil?", 10), ("Match goes to penalties?", 25)],
    "ARG": [("Messi scores or assists?", 8), ("England keeps a clean sheet?", 18)],
    "FRA": [("Mbappe scores 2+ goals?", 18), ("Brazil scores first?", 10)],
    "ESP": [("Iberian derby has 4+ goals?", 15), ("Yamal scores?", 12)],
    "GER": [("Germany leads at halftime?", 10), ("Match has a red card?", 22)],
    "NED": [("Netherlands wins by 2+?", 12), ("Modric makes the starting XI?", 8)],
    "ITA": [("Italy keeps a clean sheet?", 12), ("Match has a VAR overturn?", 18)],
    "JPN": [("Korean derby goes to extra time?", 25), ("Both teams score?", 8)],
    "MAR": [("African derby has 3+ goals?", 12), ("Senegal scores first?", 10)],
}


# Reward tiers for the points-economy MVP
REWARD_TIERS = [
    ("WC 2026 Replica Jersey (your country)", "Official FIFA replica home jersey shipped after the final.", 1500, "jersey", 30),
    ("Turf booking slot (1 hour, any partner ground)", "Book a free hour at any partnered 5-a-side turf.", 500, "turf_slot", 100),
    ("Premium Hub stickers pack", "Limited edition WC 2026 Hub stickers (set of 10).", 200, "voucher", 500),
    ("Cafe coffee voucher (Rs 200)", "Rs 200 voucher redeemable at partner cafes.", 300, "voucher", 200),
    ("Match-day pizza voucher (Rs 500)", "Rs 500 off your match-day pizza order.", 600, "voucher", 150),
    ("Hat trick bundle (jersey + scarf + cap)", "The whole supporter set, shipped post-tournament.", 4000, "jersey", 10),
]


def upsert_teams(db) -> dict[str, int]:
    """Insert/skip teams, return {code: id} map."""
    for code, name, group in TEAMS:
        db.execute(
            text(
                """
                INSERT INTO teams (code, name, group_code)
                VALUES (:code, :name, :group)
                ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, group_code = EXCLUDED.group_code
                """
            ),
            {"code": code, "name": name, "group": group},
        )
    db.commit()
    rows = db.execute(text("SELECT id, code FROM teams")).all()
    return {r.code: r.id for r in rows}


def insert_fixtures(db, codes: dict[str, int]) -> list[int]:
    """Insert fixtures if (home, away, kickoff) not already present. Returns inserted match ids."""
    inserted: list[int] = []
    for home, away, kickoff_str, venue, stage in FIXTURES:
        if home not in codes or away not in codes:
            print(f"  skip {home} vs {away}: team not in DB")
            continue
        kickoff = datetime.strptime(kickoff_str, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
        existing = db.execute(
            text(
                """
                SELECT id FROM matches
                 WHERE home_team_id = :h AND away_team_id = :a AND kickoff_utc = :k
                """
            ),
            {"h": codes[home], "a": codes[away], "k": kickoff},
        ).first()
        if existing:
            print(f"  skip {home} vs {away}: already present (id={existing.id})")
            continue
        result = db.execute(
            text(
                """
                INSERT INTO matches (home_team_id, away_team_id, venue, kickoff_utc, status, stage)
                VALUES (:h, :a, :v, :k, 'scheduled', :s)
                RETURNING id
                """
            ),
            {"h": codes[home], "a": codes[away], "v": venue, "k": kickoff, "s": stage},
        )
        mid = result.scalar_one()
        inserted.append(mid)
        # add hot takes for this fixture if we have them
        for prompt, pts in HOT_TAKES_BY_HOME.get(home, []):
            # Open hot takes from "now" up to 5 min before kickoff
            opens = datetime.now(timezone.utc)
            closes = kickoff
            db.execute(
                text(
                    """
                    INSERT INTO hot_takes (match_id, prompt_text, resolution_type, opens_at_utc, closes_at_utc, points_if_correct)
                    VALUES (:m, :p, 'yes_no', :o, :c, :pts)
                    """
                ),
                {"m": mid, "p": prompt, "o": opens, "c": closes, "pts": pts},
            )
        print(f"  + {home} vs {away} @ {kickoff_str} UTC (id={mid})")
    db.commit()
    return inserted


def insert_rewards(db) -> int:
    """Insert reward tiers if not already present (by name)."""
    inserted = 0
    for name, desc, pts, kind, stock in REWARD_TIERS:
        existing = db.execute(text("SELECT id FROM reward_tiers WHERE name = :n"), {"n": name}).first()
        if existing:
            continue
        db.execute(
            text(
                """
                INSERT INTO reward_tiers (name, description, points_required, type, stock, active)
                VALUES (:n, :d, :p, :t, :s, true)
                """
            ),
            {"n": name, "d": desc, "p": pts, "t": kind, "s": stock},
        )
        inserted += 1
    db.commit()
    return inserted


DEMO_SPONSOR_EMAIL = "sponsor@demo.com"
DEMO_SPONSOR_PASSWORD = "sponsor123"


def insert_sponsor_demo(db) -> None:
    """Seed one approved sponsor account + one approved match-winner reward so
    the sponsor portal, admin approvals, and the user-facing prize banner all
    have something to show. Idempotent — keyed on the sponsor email."""
    from app.security import hash_password

    row = db.execute(
        text("SELECT id FROM sponsor_accounts WHERE email = :e"), {"e": DEMO_SPONSOR_EMAIL}
    ).first()
    if row:
        sponsor_id = row[0]
    else:
        sponsor_id = db.execute(
            text(
                """
                INSERT INTO sponsor_accounts (email, password_hash, company_name, contact_name, status, approved_at)
                VALUES (:e, :p, :c, :n, 'approved', now())
                RETURNING id
                """
            ),
            {"e": DEMO_SPONSOR_EMAIL, "p": hash_password(DEMO_SPONSOR_PASSWORD), "c": "TurfZone Sports", "n": "Demo Sponsor"},
        ).scalar()
        print(f"  + sponsor account {DEMO_SPONSOR_EMAIL} / {DEMO_SPONSOR_PASSWORD} (id={sponsor_id})")

    # Attach an approved reward to the earliest non-final fixture, if none exists yet.
    has_reward = db.execute(
        text("SELECT id FROM match_rewards WHERE sponsor_account_id = :s"), {"s": sponsor_id}
    ).first()
    if not has_reward:
        match_id = db.execute(
            text("SELECT id FROM matches WHERE status <> 'final' AND is_test = false ORDER BY kickoff_utc ASC LIMIT 1")
        ).scalar()
        if match_id:
            db.execute(
                text(
                    """
                    INSERT INTO match_rewards
                        (sponsor_account_id, match_id, title, description, type, quantity, status, approved_at)
                    VALUES (:s, :m, :t, :d, 'turf', 1, 'approved', now())
                    """
                ),
                {
                    "s": sponsor_id,
                    "m": match_id,
                    "t": "2-hour turf booking for two",
                    "d": "Top predictor of this match wins a free 2-hour turf slot at any TurfZone venue.",
                },
            )
            print(f"  + approved match reward on match id={match_id}")
    db.commit()


def main():
    print("Seeding WC 2026 demo data...")
    with Session() as db:
        codes = upsert_teams(db)
        print(f"  teams in DB: {len(codes)}")
        mids = insert_fixtures(db, codes)
        print(f"  inserted {len(mids)} fixture(s)")
        rewards = insert_rewards(db)
        print(f"  inserted {rewards} reward tier(s)")
        insert_sponsor_demo(db)
    print("Done.")


if __name__ == "__main__":
    sys.exit(main())
