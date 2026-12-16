# ADR-0001: Flask + Vercel Serverless Entrypoint

## Context
CodeScribe AI needs a lightweight Python backend for AST analysis and LLM orchestration alongside a static frontend.

## Decision
Use Flask (`app:create_app()`) exposed via a single Vercel Python serverless function (`api/index.py`) and serve vanilla ES modules from `public/` via Vercel CDN.

## Alternatives Considered
- **FastAPI + Docker on ECS/Fly**: Higher operational overhead and always-on compute cost.
- **Next.js API routes + Python sidecar**: Splits the codebase across two runtimes and complicates deployment.

## Consequences
- Zero build step for frontend; single-command local dev (`flask --app api.index run --port 5000`).
- Bounded by Vercel's ~4.5 MB request body limit (enforcing a 4 MB zip cap) and 60s max function duration (`ADVANCE_BUDGET_SECONDS=40`).
