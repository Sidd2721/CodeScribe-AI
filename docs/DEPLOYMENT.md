# Deployment Guide

CodeScribe AI deploys on **Vercel** (static `public/` frontend + Python/Flask serverless function at `api/index.py`) with **Neon Postgres**, and includes a **Render** fallback (`render.yaml`).

---

## 1. Vercel Python & Flask Architecture

- **Entrypoint (`api/index.py`):** Vercel's Python runtime looks for a WSGI/ASGI `app` object exported from `api/index.py`. In CodeScribe AI, `api/index.py` imports `create_app` from `app` and sets `app = create_app()` (with a minimal `/api/health` fallback if `app` cannot be imported).
- **Routing & Static Files (`vercel.json`):**
  - `rewrites` routes `/api/(.*)` to `/api/index.py`.
  - Files in `public/` are served directly by Vercel's CDN at `/` (Flask's `static_folder` is ignored on Vercel serverless). Vercel bypasses rewrites for physical files in `public/`.
- **Function Duration (`maxDuration`):**
  - Vercel Hobby allows up to **300s** (default/max); Pro and Enterprise allow up to **800s** GA (1,800s beta).
  - `vercel.json` configures `api/index.py` with `"maxDuration": 60`, giving headroom above `ADVANCE_BUDGET_SECONDS` (default `40`).
- **Regions:**
  - `vercel.json` sets `"regions": ["iad1"]` (Washington, D.C., US East — Vercel's default, compatible with Hobby single-region limits and low-latency with Neon `us-east` databases).
- **Python Bundle Size Limit:**
  - Standard uncompressed Python serverless bundle limit is **500 MB** (includes source code, `.pyc` bytecode, and all packages installed from `requirements.txt`).
  - If heavy dependencies are ever added, Vercel Fluid compute supports up to **5 GB** via `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` (beta).
- **4.5 MB Request/Response Body Limit -> 4 MB Zip Cap:**
  - Vercel enforces a strict **4.5 MB** payload limit on request and response bodies (`413 FUNCTION_PAYLOAD_TOO_LARGE`).
  - To stay safely below 4.5 MB after `multipart/form-data` framing overhead, `MAX_UPLOAD_BYTES` defaults to **`4000000`** (4 MB).

---

## 2. Neon Postgres Connection Notes

- Always use Neon's **pooled** connection string (the `-pooler` hostname) for `DATABASE_URL` in Vercel Preview and Production environments, with `sslmode=require`.
- Serverless function instances scale horizontally and have short lifetimes; using the Neon pooler prevents connection exhaustion on Postgres.
- The backend uses `psycopg[binary,pool]==3.2.3`.
- Keep `TEST_DATABASE_URL` separate from Preview/Production `DATABASE_URL` (integration tests refuse to run unless the database name contains `test`).

---

## 3. Environment Variables (Preview & Production)

All variable names match `app/config.py`:

| Variable | Preview | Production | Notes |
| --- | --- | --- | --- |
| `ENV` | `preview` | `production` | App refuses to start if `ENV=production` and `AUTH_MODE!=clerk` |
| `AUTH_MODE` | `clerk` | `clerk` | Required to be `clerk` in production |
| `DATABASE_URL` | Neon pooled branch URL | Neon pooled prod URL | Include `?sslmode=require` |
| `IP_HASH_SALT` | Random secret | Random secret | Used to hash client IPs for rate limiting |
| `CLERK_PUBLISHABLE_KEY` | Clerk dev key (`pk_test_...`) | Clerk prod key (`pk_live_...`) | Served to frontend via `GET /api/config` |
| `CLERK_JWT_KEY` | Dev PEM public key | Prod PEM public key | Enables networkless JWT verification |
| `CLERK_AUTHORIZED_PARTIES` | Stable branch-alias URL | Custom production origin | Exact origin(s), comma-separated; never disable in prod |
| `ENABLE_AI` | `true` | `true` | Set `false` to force offline docs globally |
| `GEMINI_API_KEY` | Optional | Provider key | Primary/router LLM provider |
| `GROQ_API_KEY` | Optional | Provider key | Fallback/router LLM provider |
| `CEREBRAS_API_KEY` | Optional | Provider key | Optional LLM provider |
| `OPENROUTER_API_KEY` | Optional | Provider key | Optional LLM provider |
| `DAILY_BUDGETS` | Optional JSON | Optional JSON | Per-provider daily token/request caps |
| `LOG_LEVEL` | `INFO` | `INFO` | Logging verbosity |

> **Note:** `CLERK_SECRET_KEY` is not required for networkless session token verification when `CLERK_JWT_KEY` is configured.

---

## 4. Render Fallback (`render.yaml`)

If deploying outside Vercel, `render.yaml` defines a Render Python web service running the exact same `api.index:app` entrypoint with `healthCheckPath: /api/health`. Connect the same Neon pooled `DATABASE_URL` and Clerk/provider environment variables in the Render dashboard.
