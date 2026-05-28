# World Cup 2026 Prediction Hub

A prediction + competition platform for FIFA World Cup 2026. Users predict match winners, take bold "hot takes", climb global / country leaderboards, build streaks, and redeem points for real rewards (jerseys, turf bookings).

**Target launch: June 11, 2026** (World Cup opener).

See [`plan.md`](./plan.md) for the full build plan.

---

## Repo layout

```
worldcup2026/
├── api/        FastAPI backend (REST + OpenAPI). Source of truth.
├── web/        React user-facing PWA (Vite + TS + Tailwind).
├── admin/      React admin dashboard. Separate app, DB-only coupling.
├── worker/     Celery worker — match locker, points compute, hot take resolver, share-card generation.
├── infra/      Deploy configs (Railway, Cloudflare, Procfile).
└── README.md
```

---

## Local setup (Windows)

### Prerequisites
- Python 3.12+ (you have 3.14 ✓)
- Node 20+ (you have 22 ✓)
- PostgreSQL 17 (already installed at `C:\Program Files\PostgreSQL\17\` ✓)
- **Memurai Developer Edition** — Redis for Windows. Download free at https://www.memurai.com/get-memurai. Installs as a Windows service running on `localhost:6379`.

### 1. Create the database

```powershell
& "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres worldcup2026
```

When prompted, enter your Postgres password (the one you set during install).

### 2. Configure env vars

```powershell
copy api\.env.example api\.env
# Then edit api\.env and set DATABASE_URL with your postgres password
```

### 3. Install + run the API

```powershell
cd api
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

API is now live at http://localhost:8000 — OpenAPI docs at http://localhost:8000/docs.

### 4. Install + run the worker (separate terminal)

```powershell
cd worker
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
celery -A celery_app worker --loglevel=info --pool=solo
# In another terminal:
celery -A celery_app beat --loglevel=info
```

> Note: `--pool=solo` is required on Windows. Linux/Railway uses `--pool=prefork`.

### 5. Install + run the web frontend (separate terminal)

```powershell
cd web
npm install
npm run dev
```

Web is now at http://localhost:5173.

### 6. Install + run the admin frontend (separate terminal)

```powershell
cd admin
npm install
npm run dev
```

Admin is now at http://localhost:5174.

---

## Deployment

See [`infra/DEPLOY.md`](./infra/DEPLOY.md) for Railway + Cloudflare deployment instructions.

---

## Verification (smoke test before launch)

1. `cd api && pytest` — unit + integration tests
2. `cd web && npx playwright test` — end-to-end signup → predict → score → points → redeem flow
3. `cd infra && locust -f locust_pred.py --host=https://staging.worldcup2026.app` — load test (2000 concurrent)
4. Manual: sign up two accounts, predict same match, admin enters score, verify leaderboard updates within 30s.

---

## License

Proprietary — © 2026. All rights reserved.
