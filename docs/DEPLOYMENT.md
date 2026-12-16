# Deployment Guide (Vercel + Neon)

## Architecture on Vercel
- **Static assets (`public/`)**: Served directly by Vercel's CDN. Do not configure Flask's `static_folder` for production assets on Vercel.
- **Python Serverless Function (`api/index.py`)**: Vercel builds the Python application into a single serverless function exporting `app` (`from app import create_app; app = create_app()`). Do not call `app.run()` in `api/index.py`.
- **Routing (`vercel.json`)**: `/api/(.*)` rewrites to `/api/index.py/api/$1`; the WSGI boundary removes the function filename before Flask routing, while all other paths resolve against `public/`.

## Platform Limits & Configuration
- **Request body limit**: Vercel Serverless Functions reject request bodies above **~4.5 MB** (`413 FUNCTION_PAYLOAD_TOO_LARGE`). Therefore `MAX_UPLOAD_BYTES` is capped at **4,000,000 bytes (4 MB)**.
- **Bundle size limit**: Python Vercel Functions have an uncompressed bundle limit of **500 MB**. Keep `requirements.txt` lean and pinned. Use `VERCEL_ANALYZE_BUILD_OUTPUT=1` if debugging bundle size.
- **Function duration**: The Flask preset supplies the serverless runtime defaults. `ADVANCE_BUDGET_SECONDS` defaults to `40` seconds and should remain below the project's function-duration limit.
- **Region**: `iad1` (US East) in `vercel.json` to stay co-located with Neon `us-east-1` Postgres and minimize cold-start/query latency.

## Database (Neon Postgres)
- Use the **pooled** Neon connection string (`-pooler` hostname with `?sslmode=require`) for `DATABASE_URL`.
- Apply migrations in `app/db/migrations/` before deploying new schema changes.

## Required Production Environment Variables
Set these in the Vercel project dashboard (never commit values):
- `ENV=production`
- `AUTH_MODE=clerk`
- `DATABASE_URL` (Neon pooled connection string)
- `CLERK_PUBLISHABLE_KEY`
- `CLERK_JWT_KEY` (PEM public key for networkless verification)
- `CLERK_AUTHORIZED_PARTIES` (comma-separated exact origins, e.g. `https://codescribe-ai.vercel.app`)
- `IP_HASH_SALT` (random 32+ char secret)
- `ENABLE_AI=true`
- Provider keys as available: `GEMINI_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `OPENROUTER_API_KEY`
