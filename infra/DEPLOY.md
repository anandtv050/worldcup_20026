# Deploy guide — Railway + Cloudflare

This deploys the FastAPI backend, Celery worker + beat, and the two static React frontends (`web` and `admin`). Postgres + Redis run as Railway-managed services.

---

## 1. Sign up + create project

1. Go to https://railway.app and sign up (GitHub login is easiest — also lets Railway auto-deploy on push).
2. Click **New Project** → **Empty Project** → name it `worldcup2026`.

## 2. Provision Postgres + Redis

In the project canvas:
- **+ New** → **Database** → **Add PostgreSQL** (free trial / hobby tier).
- **+ New** → **Database** → **Add Redis**.

Railway will inject these env vars into linked services automatically:
- `DATABASE_URL` (Postgres) — but Railway gives the `postgres://` scheme. The API needs **`postgresql+asyncpg://`**, so override (see step 4).
- `REDIS_URL`.

## 3. Push to GitHub

Create an empty repo (private!) on GitHub, then locally:

```powershell
cd c:\Users\anand\OneDrive\Desktop\PRODUCTION\worldcup2026
git remote add origin https://github.com/<YOU>/<REPO>.git
git push -u origin main
```

## 4. Add the API service

- **+ New** → **GitHub Repo** → pick `<YOU>/<REPO>`.
- Settings → **Root Directory**: `api`
- Settings → **Build Command**: `pip install -r requirements.txt`
- Settings → **Start Command**: `alembic upgrade head && python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Variables (Settings → Variables):
  - `APP_ENV=prod`
  - `APP_SECRET=<run: python -c "import secrets; print(secrets.token_urlsafe(48))">`
  - `JWT_SECRET=<another random 48 chars>`
  - `DATABASE_URL=${{Postgres.DATABASE_URL}}` then replace prefix → `postgresql+asyncpg://...`
  - `DATABASE_URL_SYNC=${{Postgres.DATABASE_URL}}` then replace prefix → `postgresql+psycopg://...`
    *(Hack to set both — see "Railway tip" below.)*
  - `REDIS_URL=${{Redis.REDIS_URL}}`
  - `COOKIE_SECURE=true`
  - `COOKIE_DOMAIN=.worldcup2026.app` (your domain — leading dot lets cookie work on admin subdomain too)
  - `CORS_ORIGINS=https://worldcup2026.app,https://admin.worldcup2026.app`
  - `ADMIN_TOKEN=<long random string — keep secret>`
  - Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `FOOTBALL_DATA_API_KEY`, R2 keys.
- Settings → **Networking** → Generate domain → use that for now, or attach your custom domain.

> **Railway tip — async + sync DB URLs:** Railway only exposes one `DATABASE_URL`. The cleanest fix is to add a small `pre_start.sh` that rewrites it for sync, or just set both vars manually from the same Postgres credentials shown in the Postgres service's Connect tab.

## 5. Add the Worker service (same repo, different start command)

- **+ New** → **GitHub Repo** → same repo.
- Settings → **Root Directory**: `worker`
- Build: `pip install -r requirements.txt`
- Start: `celery -A celery_app worker --loglevel=info --concurrency=4 & celery -A celery_app beat --loglevel=info`
  *(Or split into two Railway services — recommended for production: one `worker`, one `beat`.)*
- Same env vars as API (Postgres + Redis URLs at minimum).

## 6. Deploy the web frontend (static)

Two options:

**Option A — Railway static serve:**
- **+ New** → **GitHub Repo** → same repo.
- Root Directory: `web`
- Build: `npm install && npm run build`
- Start: `npx serve -s dist -l $PORT`

**Option B — Cloudflare Pages (recommended, free + faster):**
- In Cloudflare dashboard → Workers & Pages → Create → Connect Git → pick the repo.
- Build command: `npm install && npm run build`
- Build output directory: `dist`
- Root directory: `web`
- Env vars: none needed (frontend talks to API via /api proxy in dev; in prod, change `BASE` in `web/src/api.ts` to your API domain, e.g. `https://api.worldcup2026.app`).

## 7. Deploy the admin frontend

Same as step 6 but with root directory `admin`. **Deploy to a separate subdomain like `admin.worldcup2026.app`** and add Cloudflare WAF rules (IP allowlist for your team's IPs) on that subdomain.

## 8. Cloudflare in front of everything

1. Add domain to Cloudflare (free plan).
2. Point DNS:
   - `worldcup2026.app` → Cloudflare Pages (web)
   - `admin.worldcup2026.app` → Cloudflare Pages (admin) **+ IP allowlist + bot fight mode high**
   - `api.worldcup2026.app` → Railway-generated CNAME for the API service
3. Cloudflare → SSL/TLS → set to **Full (strict)**.
4. Cloudflare → Security → **Bot Fight Mode**: on.
5. Cloudflare → Caching → Cache Everything rule for `/sponsors`, `/leaderboard` with 30s edge TTL.

## 9. Smoke test in prod

```bash
curl https://api.worldcup2026.app/healthz
# → {"ok":true,"env":"prod"}
```

Then sign up via the web app, submit a prediction, use the admin app to enter the score, confirm points + leaderboard update within ~30s.

## 10. Backups

Railway Postgres has automatic daily backups on paid plans. Verify under the Postgres service's **Backups** tab. Test a restore at least once before June 11.

## 11. Rollback plan if Railway fails

`infra/docker-compose.yml` (TODO — create if you need it) lets you redeploy to a Hetzner / Contabo / DigitalOcean VPS in ~2 hours: install Docker, copy `.env.prod`, run `docker compose up -d`. Same code, different host.
