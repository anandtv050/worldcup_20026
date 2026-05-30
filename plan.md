# World Cup 2026 Prediction Platform — Build Plan

## Context

**Why we are building this:** FIFA World Cup 2026 kicks off **June 11, 2026** (~13 days from today, 2026-05-28). The product is a prediction platform where users predict match winners, vote in polls, earn points, climb a leaderboard, and redeem points for real rewards (jerseys, turf bookings). Revenue comes from sponsor banners + affiliate shop commissions.

**Reality check on scope:** The user's framing — "this World Cup should be taken over by this website" — implies launch by June 11 and surviving traffic spikes around match kickoffs. With a small team (2–4) and 13 days, the plan below is a **focused MVP**: web-first (PWA-installable), Flutter mobile module added in Phase 2 reusing the same API.

**Two driving motivations (user-articulated):**
1. **Reward-seekers**: "people come for rewards, when reward comes the page will hit." → rewards + leaderboard are the conversion centerpiece.
2. **Status-seekers / flexers**: "I want to prove I'm smarter than others." → XP, levels, streaks, share cards, country/friends rankings turn the product into a *competition platform*, not a poll.

These two audiences are complementary: rewards retain casual users, status retains daily power users. The plan serves both.

**Long-term play:** capture World Cup traffic → convert to **email list + WhatsApp audience** → reuse as the founding userbase of a year-round sports prediction platform (EPL, IPL, Champions League). Every flow must capture email and (optionally) WhatsApp opt-in.

---

## Tech stack (chosen)

| Layer | Choice | Why |
|---|---|---|
| Backend API | **FastAPI (Python 3.12) + async** | Team knows it; handles 5–10k RPS with uvicorn workers; auto-generates OpenAPI for Flutter |
| Database | **PostgreSQL 16** | Strong consistency for points/rewards; PgBouncer for pooling |
| Cache / spike absorber | **Redis 7** | Live leaderboards (sorted sets), current-match cache, rate limit counters, session blacklist |
| Background jobs | **Celery + Redis broker** | Match lock-at-kickoff, points computation after final whistle, email/push |
| Frontend (web) | **React 18 + Vite + TypeScript + Tailwind + TanStack Query** | SPA + PWA installable; same API as Flutter later |
| Admin | **Separate React app** (sibling folder, DB-only coupling — per existing memory rule) | Never bundled into main user app |
| Auth | **Email/password + Google OAuth (authlib) + JWT in httpOnly cookies** | Secure, low friction |
| Hosting | **Railway** (recommended) or Render | Managed Postgres + Redis; deploy-from-git saves ~2 days of DevOps |
| CDN / WAF | **Cloudflare (free tier)** in front of everything | Absorbs static traffic; basic DDoS shielding for kickoff spikes |
| Fixture data | **football-data.org free tier** (10 req/min) cron-pulled daily → stored in our DB as source of truth | Free; we tolerate 1-day latency for fixtures, manual override for live scores |

---

## Repo layout (sibling folders, per existing memory rule on admin separation)

```
worldcup2026/
├── api/            FastAPI backend (REST + OpenAPI)
├── web/            React user-facing PWA
├── admin/          React admin dashboard (separate app, DB-only shared)
├── worker/         Celery worker (match lock, points compute, fixture sync)
├── infra/          docker-compose.yml, Caddyfile, Railway config, .env.example
└── README.md
```

---

## Data model (core tables)

- **users** — id, email, password_hash, google_sub, display_name, avatar_url, country, tz, total_points, xp, level, current_streak, best_streak, whatsapp_optin, created_at, email_verified_at
- **teams** — id, code (BRA, FRA…), name, flag_url, group_code
- **matches** — id, fifa_match_id, home_team_id, away_team_id, venue, kickoff_utc, status (scheduled/locked/live/final), home_score, away_score, stage (group/r16/qf/sf/final)
- **predictions** — id, user_id, match_id, predicted_home_score, predicted_away_score, predicted_winner_team_id, confidence_pct (1–100, user picks), locked_at, points_awarded, UNIQUE(user_id, match_id)
- **hot_takes** — id, match_id, prompt_text (e.g. "Mbappé scores 2+"), resolution_type (yes_no / over_under / player_event), opens_at_utc, closes_at_utc, resolved_value, points_if_correct (admin sets — bolder takes worth more)
- **hot_take_picks** — id, user_id, hot_take_id, user_answer, points_awarded, UNIQUE(user_id, hot_take_id)
- **polls** — id, question, options_json, opens_at_utc, closes_at_utc, status
- **poll_votes** — id, user_id, poll_id, option_index, UNIQUE(user_id, poll_id)
- **points_ledger** — id, user_id, delta, reason (prediction_win, hot_take_win, streak_bonus, poll_correct, daily_login, redeem), ref_table, ref_id, created_at  *(append-only audit log)*
- **xp_levels** (lookup) — level, xp_required, title (Rookie/Analyst/Guru…)
- **friendships** — id, user_id, friend_user_id, status (pending/accepted), created_at, UNIQUE(user_id, friend_user_id) *(Phase 2)*
- **match_comments** — id, user_id, match_id, body, parent_id (nullable for threads), upvotes, is_hidden, created_at *(Phase 2)*
- **reward_tiers** — id, name, points_required, image_url, stock, type (jersey/turf_slot/voucher), active
- **redemptions** — id, user_id, reward_tier_id, points_spent, status (pending/fulfilled/rejected), shipping_json, admin_notes, created_at
- **sponsors** — id, name, logo_url, banner_url, target_url, slot (home/match/leaderboard), active_from, active_to
- **affiliate_products** — id, sponsor_id, title, image_url, price, affiliate_url, commission_pct, active
- **click_logs** — id, user_id (nullable), affiliate_product_id, ip_hash, created_at  *(for commission reconciliation)*
- **share_events** — id, user_id, share_type (prediction/leaderboard/level_up), ref_id, platform (whatsapp/twitter/instagram/copy), created_at *(measure viral loop)*

All timestamps stored as **UTC `timestamptz`**. Conversion to user's local time happens in the React layer using `user.tz` (defaulted from IP geolocation on signup, overridable in profile).

---

## Core flows

### 1. Prediction lifecycle (the critical one)
1. User opens match card → sees kickoff time in their local TZ + countdown.
2. User submits prediction → server validates `now_utc < match.kickoff_utc` (server clock is the only source of truth — no client-side time trust).
3. Celery beat job runs every minute: any match where `kickoff_utc <= now_utc` and `status='scheduled'` flips to `status='locked'`. All further prediction writes for that match return 403.
4. After admin enters final score (or fixture API confirms), Celery `compute_points_for_match(match_id)` runs:
   - Exact score → 10 pts
   - Correct winner + correct goal difference → 7 pts
   - Correct winner only → 5 pts
   - Wrong → 0 pts
   - Writes to `points_ledger`, updates `users.total_points`, updates Redis leaderboard sorted set.
5. Points computation is **idempotent** — keyed by `(match_id, user_id)` in ledger so reruns are safe.

### 2. Hot Take Predictions (engagement driver)
- Admin creates 2–5 hot takes per match (e.g. "Mbappé scores 2+", "Match goes to penalties", "Underdog wins") with point values that scale with boldness (5–25 pts).
- User picks yes/no or option before kickoff. Same lock mechanism as match predictions.
- After match: admin enters resolution (or auto-resolve when football-data.org provides stats). Celery awards `points_if_correct` to winners.
- UI shows live "% of users who agree with you" — drives debate, makes share cards punchier ("87% disagreed with me and I was right").

### 3. XP, Levels, Streaks
- **XP**: every points award also adds XP (1:1 with points). XP only grows — never decreases on redemption (decouples flexing from spending).
- **Levels**: computed from XP via `xp_levels` lookup (Rookie 0–99, Analyst 500–1499, Guru 5000+, etc.). Level-up triggers a celebratory toast + share card.
- **Streaks**: `current_streak` increments on every correct match prediction, resets to 0 on a wrong one. After 3/5/10 streak, bonus points awarded (+5/+15/+50). Shown on profile as "🔥 7-day streak."

### 4. Leaderboards (global + country + friends)
- Redis sorted sets:
  - `leaderboard:overall` — global all-time
  - `leaderboard:country:{ISO}` — per-country (computed by worker, refreshed every 5 min)
  - `leaderboard:daily:YYYY-MM-DD` — daily slice
  - `leaderboard:friends:{user_id}` — built on-demand from `friendships` (Phase 2)
- API endpoint reads top 100 from Redis; user's own rank via `ZREVRANK`.
- Postgres is the source of truth; Redis is rebuildable.

### 5. Shareable prediction cards (viral loop)
- After every prediction submit and every level-up, server generates a **1080x1080 PNG** share card via Pillow (or `html-to-image` if richer styling needed): team badges, predicted score, user's level, current rank.
- Stored in CDN-fronted S3-compatible bucket (Cloudflare R2 — free egress).
- Native Web Share API → WhatsApp / Twitter / Instagram Stories. Each share writes to `share_events` for funnel analytics.
- Share URL deep-links to the match prediction page with a referral param → signup attribution.

### 6. Rewards (points-only MVP, manual fulfillment)
- User browses `reward_tiers`, hits "Redeem" → creates `redemptions` row, decrements `users.total_points` atomically inside a Postgres transaction with row-level lock.
- Admin sees pending redemptions, marks fulfilled with tracking/notes. No automatic shipping integration in MVP.

### 7. Sponsors + affiliate (now, not Phase 2 — per user direction)
- Admin uploads sponsor banner + target URL → appears in rotating slots (home hero, between match cards, leaderboard footer).
- Affiliate products live in a `/shop` tab; clicks logged to `click_logs` with IP hash for fraud check.
- Commission reconciliation is **manual** (admin exports CSV monthly, matches with sponsor reports). Building automated commission tracking is not feasible in 13 days.

### 8. Audience capture (long-term play)
- Every signup auto-subscribed to email list (with one-click unsubscribe — CAN-SPAM/GDPR safe).
- During onboarding, optional **WhatsApp opt-in checkbox** ("Get match alerts on WhatsApp") → stores `whatsapp_optin=true` + phone. Phase 2 connects to WhatsApp Business API for broadcast.
- Pre-match reminder emails (T-30 min for matches where user hasn't predicted yet) via Resend/Postmark.
- Post-tournament: this list = launch list for year-round prediction product (EPL, IPL, Champions League).

### 9. Timezone handling
- Server: always UTC.
- On signup: detect `tz` from `Accept-Language` + IP → store in `users.tz`.
- Frontend uses `Intl.DateTimeFormat(user.tz)` to render all times.
- Kickoff countdowns recalculated client-side every second using `(kickoff_utc - Date.now())`.

---

## Security checklist (must-do, non-negotiable)

- [ ] JWT in **httpOnly + Secure + SameSite=Lax** cookies (never localStorage)
- [ ] CSRF tokens on all state-changing endpoints (FastAPI `fastapi-csrf-protect`)
- [ ] Bcrypt password hashing (cost 12)
- [ ] Email verification before first prediction (anti-multi-account)
- [ ] Rate limiting via `slowapi`: 5 predictions/min, 100 reads/min per IP+user
- [ ] Strict CORS allowlist (web + admin domains only)
- [ ] CSP headers: `default-src 'self'; img-src 'self' https: data:`
- [ ] Cloudflare WAF + bot fight mode enabled before launch
- [ ] All inputs validated via Pydantic models; never raw SQL — only SQLAlchemy ORM
- [ ] Secrets in env vars only, never in repo; Railway/Render manages them
- [ ] Admin app on separate subdomain (`admin.worldcup2026.app`) with IP allowlist + 2FA
- [ ] Daily Postgres backups (Railway auto-handles); test restore once before launch

---

## Traffic spike strategy (kickoff minute = peak)

- Reads (leaderboard, match list) served from Redis with 10-30s TTL.
- Prediction writes: protected by Redis-based rate limit; on overload return queued response.
- Postgres connections through **PgBouncer transaction mode** — 1000+ web connections collapse to ~20 DB connections.
- Static assets (logos, flags, sponsor banners) on **Cloudflare CDN**, cache 1 day.
- Background workers scale independently — points computation queued, never blocks user request.
- Smoke load test with **Locust** before June 11: target 2000 concurrent users, p95 < 500ms.

---

## 13-day schedule (with buffer)

| Days | Milestone |
|---|---|
| **D1–2 (May 28–29)** | Repo scaffold, FastAPI + Postgres + Redis docker-compose, Alembic migrations for all tables, Google OAuth + email auth, deploy skeleton to Railway, Cloudflare DNS |
| **D3–4 (May 30–31)** | Admin app (sibling folder): match CRUD, sponsor CRUD, reward CRUD, redemption queue. Fixture importer cron from football-data.org |
| **D5–7 (Jun 1–3)** | User web: signup/login (incl. WhatsApp opt-in), match list with TZ-aware countdown, **match prediction + hot take pick** UI with server-side lock check, profile + points + XP/level + streak display |
| **D8–9 (Jun 4–5)** | Leaderboards (global + country in Redis sorted sets), Celery worker (match locker, points computer with idempotency, streak/XP/level updates, hot-take resolver), reward redemption flow, **share card PNG generator** (Pillow → Cloudflare R2) |
| **D10 (Jun 6)** | Sponsor banner rendering, `/shop` affiliate page, click logging, pre-match reminder emails (Resend) |
| **D11 (Jun 7)** | Security hardening pass (full checklist above), Cloudflare WAF, rate limits, CSP, admin 2FA |
| **D12 (Jun 8)** | Locust load test (2000 concurrent), fix bottlenecks, backup-restore drill |
| **D13 (Jun 9)** | Bug fix buffer, PWA manifest + offline shell, content seeding (32 teams, sponsor banners, initial rewards) |
| **Jun 10** | Soft launch / dress rehearsal |
| **Jun 11** | World Cup opener — **live** |

---

## Critical risks + mitigations

1. **football-data.org rate limit too tight for live scores** → fallback: admin manually closes matches + enters scores via admin dashboard (already built). Free API used for fixtures only.
2. **Email deliverability** → use Postmark or Resend (~free tier) for transactional, never SMTP from app server.
3. **Single point of failure on Railway** → keep DB backups + a known-good docker-compose so we can redeploy to Hetzner VPS in <2 hours if PaaS fails.
4. **Reward fulfillment dispute** → `points_ledger` is append-only audit trail; every redemption tied to a ledger row; admin notes mandatory.
5. **Scope creep mid-build** → strict freeze on features after D9. Anything new = post-launch.
6. **13-day timeline is aggressive** → if D7 status check shows we're behind, drop polls + affiliate shop to Phase 2 first (predictions + leaderboard + rewards are the core loop).

---

## Verification (how we know it works end-to-end)

1. **Unit/integration tests** — pytest for points computation idempotency, prediction lock enforcement, redemption atomicity. Target: ≥70% coverage on `api/` business logic.
2. **End-to-end smoke flow** (Playwright in `web/`): signup → verify email → submit prediction → admin enters score → points appear in profile → redeem reward → admin sees redemption.
3. **Load test** (Locust) on staging: 2000 virtual users submitting predictions in a 60-second window. Pass = p95 < 500ms, 0 errors, no DB connection pool exhaustion.
4. **Security audit** — run `/security-review` skill on D11 before freeze. Address all high/critical findings.
5. **Backup drill** — restore yesterday's Postgres dump to a fresh DB and run smoke flow against it. Pass = identical behavior.
6. **Soft launch** Jun 10 — invite 20–50 real users, watch metrics for 4 hours, fix anything red.

---

## Out of scope for June 11 launch (Phase 2)

- Flutter mobile app (uses same `api/` — start D14)
- **Friends leaderboard + friendship/invite system** (needs social graph + invite flow)
- **Match comments / discussion threads / reactions** (moderation + abuse risk too high for launch week)
- **WhatsApp Business API broadcasts** (opt-in captured at launch, broadcast infra Phase 2)
- Polls (kept in data model; UI deferred — hot takes cover the same need with more engagement)
- Automated affiliate commission reconciliation
- Live commentary / push notifications
- Group/private leagues among friends
- Multi-language (English-only at launch)
