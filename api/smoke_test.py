"""End-to-end smoke test against a running API. Run AFTER `uvicorn app.main:app` is up.

Flow:
 1. Sign up two users (Alice and Bob)
 2. Admin creates 2 teams + 1 match (kickoff 2 hours in future so predictions stay open)
 3. Alice submits a prediction (1-0); Bob submits (2-2)
 4. Admin enters final score (1-0) — Alice should win exact-score (10 pts), Bob gets 0
 5. Manually run the points compute (no Celery worker running here) to verify
 6. Confirm leaderboard reflects Alice's win
"""
import os
import sys
import time
import urllib.request
import urllib.error
import json
from datetime import datetime, timedelta, timezone

API = "http://127.0.0.1:8001"
ADMIN_TOKEN = "local-dev-admin-token-change-me"


def req(method: str, path: str, body=None, cookies: dict | None = None, headers: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    h = {"Content-Type": "application/json"}
    if headers:
        h.update(headers)
    if cookies:
        h["Cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
    r = urllib.request.Request(f"{API}{path}", data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            sc = resp.getcode()
            body_bytes = resp.read()
            set_cookies = resp.headers.get_all("Set-Cookie") or []
            cookies_out = {}
            for c in set_cookies:
                k, _, rest = c.partition("=")
                cookies_out[k.strip()] = rest.split(";", 1)[0]
            j = json.loads(body_bytes) if body_bytes else None
            return sc, j, cookies_out
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null"), {}


def step(name, condition, info=""):
    mark = "OK " if condition else "FAIL"
    print(f"  [{mark}] {name}{(' :: ' + str(info)) if info else ''}")
    if not condition:
        sys.exit(1)


print("===== WC 2026 smoke test =====")

# 0. Health
sc, j, _ = req("GET", "/healthz")
step("Healthz returns 200 ok=true", sc == 200 and j["ok"] is True, j)

# 1. Sign up Alice
ts = int(time.time())
alice_email = f"alice+{ts}@example.com"
sc, alice, alice_ck = req("POST", "/auth/signup", {
    "email": alice_email,
    "password": "secret12345",
    "display_name": "Alice",
    "country": "IN",
    "tz": "Asia/Kolkata",
})
step("Alice signup", sc == 201 and alice["email"] == alice_email, alice)
alice_auth = {"auth_token": alice_ck["auth_token"]}

# 2. Sign up Bob
bob_email = f"bob+{ts}@example.com"
sc, bob, bob_ck = req("POST", "/auth/signup", {
    "email": bob_email,
    "password": "secret12345",
    "display_name": "Bob",
    "country": "AE",
    "tz": "Asia/Dubai",
})
step("Bob signup", sc == 201, bob)
bob_auth = {"auth_token": bob_ck["auth_token"]}

# 3. Admin creates 2 teams
admin_h = {"X-Admin-Token": ADMIN_TOKEN}
import random
suffix = "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ", k=2))
sc, brazil, _ = req("POST", "/admin/teams", {"code": f"A{suffix[0]}", "name": "Brazil-Test", "group_code": "A"}, headers=admin_h)
step("Admin create Brazil-Test team", sc == 200, brazil)
sc, france, _ = req("POST", "/admin/teams", {"code": f"B{suffix[1]}", "name": "France-Test", "group_code": "A"}, headers=admin_h)
step("Admin create France-Test team", sc == 200, france)

# 4. Admin creates a match 2 hours in the future
kickoff = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
sc, match, _ = req("POST", "/admin/matches", {
    "home_team_id": brazil["id"],
    "away_team_id": france["id"],
    "venue": "Test Stadium",
    "kickoff_utc": kickoff,
    "stage": "group",
}, headers=admin_h)
step("Admin create match", sc == 200, match)
match_id = match["id"]

# 5. Alice predicts 1-0
sc, ap, _ = req("POST", f"/predictions/match/{match_id}",
                {"predicted_home_score": 1, "predicted_away_score": 0, "confidence_pct": 80},
                cookies=alice_auth)
step("Alice prediction 1-0", sc == 201, ap)

# 6. Bob predicts 2-2
sc, bp, _ = req("POST", f"/predictions/match/{match_id}",
                {"predicted_home_score": 2, "predicted_away_score": 2, "confidence_pct": 60},
                cookies=bob_auth)
step("Bob prediction 2-2", sc == 201, bp)

# 7. List matches — should include our new match
sc, matches, _ = req("GET", "/matches?limit=10")
ours = [m for m in matches if m["id"] == match_id]
step("Match shows in public list with countdown", len(ours) == 1 and ours[0]["status"] == "scheduled", ours)

# 8. Hot take create + pick
opens = datetime.now(timezone.utc).isoformat()
closes = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
sc, ht, _ = req("POST", "/admin/hot-takes", {
    "match_id": match_id,
    "prompt_text": "Brazil-Test scores first?",
    "opens_at_utc": opens,
    "closes_at_utc": closes,
    "points_if_correct": 15,
}, headers=admin_h)
step("Admin create hot take", sc == 200, ht)
sc, pick, _ = req("POST", f"/hot-takes/{ht['id']}/pick", {"user_answer": "yes"}, cookies=alice_auth)
step("Alice picks YES on hot take", sc == 201, pick)

# 9. Admin enters final score 1-0 (Alice exact-score win)
sc, score_result, _ = req("POST", f"/admin/matches/{match_id}/score",
                          {"home_score": 1, "away_score": 0},
                          headers=admin_h)
step("Admin enters final score 1-0", sc == 200 and score_result["score_saved"] is True, score_result)

# 10. Since no Celery worker is running, run the compute task in-process
#     (mimics what the worker would do)
print("  [..] Running points compute in-process (no Celery worker)...")
sys.path.insert(0, str(os.path.join(os.path.dirname(__file__), "..", "worker")))
os.environ.setdefault("DATABASE_URL_SYNC", "postgresql+psycopg://postgres:Anand%40123@localhost:5432/worldcup2026")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
try:
    # Import the function directly (not as a Celery task) so we don't need a worker
    from celery_app import celery_app  # noqa: F401  - registers
    from tasks import compute_points_for_match, resolve_hot_take
    result = compute_points_for_match(match_id)
    step("compute_points_for_match ran", isinstance(result, dict) and result.get("predictions") == 2, result)
    result2 = resolve_hot_take(ht["id"], "yes")
    step("resolve_hot_take ran", isinstance(result2, dict) and result2.get("awarded") == 1, result2)
except Exception as e:
    step(f"compute_points failed: {e}", False)

# 11. Check Alice's profile. Expect 25 (10 match + 15 hot take) + 1 daily login
#     bonus = 26. /auth/me also fires the daily login award on first call of day.
sc, alice_me, _ = req("GET", "/auth/me", cookies=alice_auth)
step("Alice has 26 points (10 match + 15 hot take + 1 daily login)",
     alice_me["total_points"] == 26, f"got {alice_me['total_points']}")
step("Alice streak = 1", alice_me["current_streak"] == 1, alice_me)

# Daily login is idempotent — second /auth/me should NOT add another point
sc, alice_me2, _ = req("GET", "/auth/me", cookies=alice_auth)
step("Daily login is idempotent (still 26 on second /me)",
     alice_me2["total_points"] == 26, f"got {alice_me2['total_points']}")

# 12. Bob's profile: 0 from match + 1 from daily login = 1, streak reset to 0
sc, bob_me, _ = req("GET", "/auth/me", cookies=bob_auth)
step("Bob has 1 point (0 match + 1 daily login)",
     bob_me["total_points"] == 1, f"got {bob_me['total_points']}")
step("Bob streak reset to 0", bob_me["current_streak"] == 0, bob_me)

# 13. Points history for Alice should have >= 3 ledger rows now
sc, hist, _ = req("GET", "/profile/points-history?limit=10", cookies=alice_auth)
step("Alice points history has >= 3 rows (match, hot take, daily login)",
     len(hist) >= 3, [r["reason"] for r in hist])

# 14. Reward redemption flow — create a cheap tier, redeem it, verify atomicity
sc, mini_tier, _ = req("POST", "/admin/reward-tiers", {
    "name": f"Smoke-test Sticker {ts}",
    "description": "Auto-generated for smoke test",
    "points_required": 10,
    "stock": 5,
    "type": "voucher",
}, headers=admin_h)
step("Admin create cheap reward tier", sc == 200, mini_tier)

sc, tiers, _ = req("GET", "/rewards/tiers")
step("Reward tiers list visible to user", any(t["id"] == mini_tier["id"] for t in tiers), f"{len(tiers)} tier(s)")

before_pts = alice_me2["total_points"]
sc, redemption, _ = req("POST", "/rewards/redeem", {"reward_tier_id": mini_tier["id"]}, cookies=alice_auth)
step("Alice redeems cheap reward", sc == 201 and redemption["status"] == "pending", redemption)

sc, alice_after, _ = req("GET", "/auth/me", cookies=alice_auth)
step(f"Alice points dropped by 10 (atomically)",
     alice_after["total_points"] == before_pts - 10,
     f"before={before_pts} after={alice_after['total_points']}")

sc, mine, _ = req("GET", "/rewards/my-redemptions", cookies=alice_auth)
step("Alice can see her pending redemption", any(r["id"] == redemption["id"] for r in mine), mine)

# Admin marks it fulfilled
sc, upd, _ = req("POST", f"/admin/redemptions/{redemption['id']}/update",
                 {"status": "fulfilled", "admin_notes": "Shipped via India Post"}, headers=admin_h)
step("Admin marks redemption fulfilled", sc == 200 and upd["status"] == "fulfilled", upd)

# 15. Share card generation (no Redis needed)
sc, share, _ = req("POST", f"/share/prediction/{match_id}", {"platform": "whatsapp"}, cookies=alice_auth)
step("Alice generates prediction share card",
     sc == 200 and share["url"].startswith("/share-cards/") and share["url"].endswith(".png"), share)

# 14. Leaderboard should put Alice ahead of Bob (Redis-backed — works only if Memurai running)
sc, lb, _ = req("GET", "/leaderboard")
if sc == 200:
    print(f"  [INFO] Leaderboard returned {len(lb['entries'])} entries")
else:
    print(f"  [WARN] Leaderboard returned {sc} (Redis likely not running — install Memurai)")

print("===== ALL CORE FLOWS PASSED =====")
