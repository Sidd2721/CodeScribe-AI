# ADR-001: Flask on Vercel Serverless with Render Fallback

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
CodeScribe AI needs a lightweight HTTP backend for Python AST analysis, graph computation, and LLM orchestration, paired with a static vanilla JS frontend. The deployment target must require minimal operational overhead, scale to zero when idle, and remain portable so the application is not locked into a single hosting provider's proprietary runtime.

## Decision
We build the backend as a standard **Flask** WSGI application (`app:create_app()`) exposed via `api/index.py` for **Vercel** serverless functions (`maxDuration: 60` in `iad1`, with `/api/(.*)` rewritten to `/api/index.py` and `public/` served directly by Vercel CDN). We also maintain a **Render** fallback (`render.yaml`) running the exact same `api.index:app` entrypoint against the same Neon Postgres database.

Key constraints accepted by this decision:
- Vercel's 4.5 MB request/response body limit sets `MAX_UPLOAD_BYTES` to `4_000_000` (4 MB) for zip uploads.
- Vercel's 60s function timeout sets `ADVANCE_BUDGET_SECONDS` to `40`s for time-boxed job steps.

## Alternatives Considered
1. **FastAPI + ASGI on dedicated containers (ECS / Fly.io):** Adds container orchestration, always-on compute cost, and ASGI/sync-driver complexity when `ast.parse` and `networkx` are CPU-bound and synchronous.
2. **Next.js API routes (Node.js) + Python microservice:** Splits the codebase across two runtimes and requires cross-service RPC for AST parsing, violating the single-service simplicity goal.
3. **Vercel-only proprietary handlers:** Couples routes to Vercel's request/response objects, preventing a clean fallback to Render or local `flask run`.

## Consequences
- **Positive:** Zero-ops static CDN + serverless scaling, local parity via `flask --app api.index run --port 5000`, and instant portability to Render (`render.yaml`) with no code changes.
- **Negative:** Cold starts on serverless invocations and a hard 4.5 MB payload ceiling (mitigated by 4 MB zip cap and GitHub zipball import). Long-running AI jobs cannot execute in one HTTP request (addressed by ADR-003).
