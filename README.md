# World Cup 2026 Prediction Hub

Predict every match. Take bold "hot takes". Climb the global + country leaderboard. Build streaks. Cash points in for jerseys, turf-booking slots, and vouchers.

**Target launch: June 11, 2026** (FIFA World Cup 2026 opener).

See [`plan.md`](./plan.md) for the full build plan.

---

## What works today (verified)

- **34/34 pytest tests pass** + a 22-assertion end-to-end smoke test
- Email/password auth with httpOnly JWT cookies (+ Google OAuth wired but optional)
- Match listing with TZ-aware countdown
- Predictions with **server-side kickoff lock** (no client-side time trust)
- Hot takes with bold-take points (+5..+25)
- Points compute (exact / correct winner+GD / correct winner / wrong): 10 / 7 / 5 / 0
- Idempotent points ledger (re-running compute is safe)
- Streaks with milestone bonuses (+5/+15/+50/+200 at 3/5/10/20)
- **Daily login bonus** (+1, idempotent per UTC day)
- Global + country leaderboards (Redis sorted sets — needs Memurai)
- Reward redemption with **atomic point deduction** + admin fulfillment workflow
- Sponsors + affiliate `/shop` with click logging
- **Share cards**: 1080x1080 PNGs via Pillow → local in dev, Cloudflare R2 in prod
- **Hot take community signal** (% who agreed with each option)
- Token-gated admin app with full CRUD + lists + stats + redemption queue
- **Sponsor self-service portal**: sponsors sign up → admin approves → they upload
  match-winner rewards (turf/jersey/voucher) tied to a match → admin approves each
  reward → it shows on the match in the user app ("🏆 Win this · top predictor")
- Real WC2026 data seeded: 48 teams, 10 opening fixtures, hot takes, 6 reward tiers,
  1 demo sponsor (`sponsor@demo.com` / `sponsor123`) with an approved match reward

---

## Repo layout

```
worldcup2026/
├── api/        FastAPI backend (REST + OpenAPI). Source of truth.
│   ├── app/    Routers, models, schemas, share-card generator
│   ├── tests/  34 pytest tests
│   └── smoke_test.py  end-to-end live test, 22 assertions
├── web/        React user-facing PWA (Vite + TS + Tailwind + TanStack Query)
├── admin/      React admin dashboard. Separate app, DB-only coupled.
├── sponsor/    React sponsor self-service portal (upload match rewards)
├── worker/     Celery worker — match locker, points compute, fixture importer
├── infra/      Procfile, Railway config, DEPLOY.md
└── README.md
```

---

## Local setup (Windows)

### Prerequisites
- **Python 3.12** (already installed at `C:\Users\anand\AppData\Local\Programs\Python\Python312\python.exe`. Python 3.14 doesn't have wheels for Pillow/asyncpg/pydantic-core yet — DO NOT use it.)
- **Node 20+** (you have 22)
- **PostgreSQL 17** (already installed)
- **Memurai Developer Edition** — Redis for Windows. https://www.memurai.com/get-memurai (free, runs as Windows service)

### One-time setup

```powershell
# 1. Create the database
& "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres worldcup2026

# 2. Copy and edit env. Set DATABASE_URL with your Postgres password (URL-encoded).
copy api\.env.example api\.env
# Then open api\.env and replace YOUR_POSTGRES_PASSWORD. If your password has '@', use '%40'.

# 3. Install API + worker deps
cd api
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python seed_demo_data.py   # 48 teams + 10 fixtures + 6 rewards
deactivate
cd ..

# 4. Install web + admin + sponsor
cd web && npm install && cd ..
cd admin && npm install && cd ..
cd sponsor && npm install && cd ..
```

### Run (4 terminals)

```powershell
# Terminal 1 — API
cd api && .venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — Celery worker (needs Memurai running)
cd worker && python -m venv .venv && .venv\Scripts\Activate.ps1
pip install -r requirements.txt
celery -A celery_app worker --loglevel=info --pool=solo
# (in another terminal: celery -A celery_app beat --loglevel=info)

# Terminal 3 — Web
cd web && npm run dev
# Open http://localhost:5173

# Terminal 4 — Admin
cd admin && npm run dev
# Open http://localhost:5174
# Paste the ADMIN_TOKEN from api\.env on first load

# Terminal 5 — Sponsor portal
cd sponsor && npm run dev
# Open http://localhost:5176
# Log in with the seeded demo sponsor (sponsor@demo.com / sponsor123),
# or sign up a new one and approve it from the admin "Sponsor accounts" tab.
```

### Verify (everything in one shot)

```powershell
cd api && .venv\Scripts\Activate.ps1
python smoke_test.py    # 22 live assertions vs running API
pytest tests/           # 34 unit/integration tests
```

---

## Production deploy

See [`infra/DEPLOY.md`](./infra/DEPLOY.md) — Railway + Cloudflare, ~30 minutes including DNS propagation.

Short version:
1. Push to GitHub
2. Railway: import repo → add Postgres + Redis services → 3 services (`api`, `worker`, `admin`) pointing at this repo with different root directories + start commands
3. Cloudflare: DNS for `worldcup2026.app`, `admin.worldcup2026.app`, `api.worldcup2026.app`
4. Cloudflare WAF + bot fight mode on the admin subdomain

---

## API surface

OpenAPI docs at `http://localhost:8000/docs` once the API is running. Key routes:

- **Auth**: `POST /auth/{signup,login,logout}`, `GET /auth/me`, `GET /auth/google/{login,callback}`
- **Matches**: `GET /matches`, `GET /matches/upcoming`, `GET /matches/{id}`
- **Predictions**: `POST /predictions/match/{id}`, `GET /predictions/{mine,match/{id}}`
- **Hot takes**: `GET /hot-takes/match/{id}`, `POST /hot-takes/{id}/pick`, `GET /hot-takes/{id}/signal`, `GET /hot-takes/mine`
- **Leaderboard**: `GET /leaderboard`, `GET /leaderboard/country/{ISO}`
- **Profile**: `GET /profile/points-history`, `PATCH /profile`
- **Rewards**: `GET /rewards/tiers`, `POST /rewards/redeem`, `GET /rewards/my-redemptions`
- **Shop**: `GET /shop/products`, `GET /shop/click/{id}` (302 + log), `GET /sponsors`
- **Share**: `POST /share/{prediction/{id},level-up,streak}`, `GET /share-cards/{filename}`
- **Match rewards** (public): `GET /match-rewards/match/{id}` (approved sponsor prizes for a match)
- **Sponsor portal** (`sponsor_token` cookie): `POST /sponsor/{signup,login,logout}`, `GET /sponsor/me`, `GET /sponsor/matches`, `GET/POST /sponsor/rewards`, `PATCH/DELETE /sponsor/rewards/{id}`
- **Admin** (X-Admin-Token header): create/list teams, matches, hot-takes, rewards, sponsors, products, redemptions; submit scores; resolve hot takes; update redemption status; approve/suspend sponsor accounts (`/admin/sponsor-accounts`); approve/reject sponsor rewards (`/admin/match-rewards`); `GET /admin/stats`

---

## What's still pending (post-launch / nice-to-have)

- **Google OAuth credentials** (currently disabled when env vars empty)
- **Resend API key** for transactional email + pre-match reminders
- **Real football-data.org API key** (importer is built, runs daily via Celery beat)
- **Cloudflare R2 credentials** (share cards work locally without it)
- **Auto-awarding sponsor rewards to match winners** — the sponsor→approve→display
  loop is live; actually picking the winning predictor(s) and fulfilling the prize
  still needs a "winner" definition + worker step (currently admin handles fulfillment)
- **Friends leaderboard + match comments** (Phase 2 per `plan.md`)
- **WhatsApp Business broadcasts** (opt-in captured at signup, broadcast infra deferred)
- **Flutter mobile app** (same API)

---

## License

Proprietary — © 2026. All rights reserved.
