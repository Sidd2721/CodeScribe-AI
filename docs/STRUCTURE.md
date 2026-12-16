# Repository Structure

- `api/index.py`: Vercel Python serverless entrypoint (`create_app()` + local dev static fallback).
- `app/__init__.py`: Flask app factory, blueprint registration, error handlers.
- `app/config.py`: Env-validated `Settings` dataclass and limits.
- `app/errors.py`: RFC 9457 `application/problem+json` error handlers and `X-Request-ID`.
- `app/routes.py`: Core API routes (`/api/health`, `/api/analyze`, `/api/jobs/*`, `/api/me/*`).
- `app/auth/`: Clerk JWT verification (`verifier.py`), `current_user`/`require_auth` (`__init__.py`), `/api/config` & `/api/me` (`routes.py`).
- `app/analysis/`: AST-only extraction (`engine.py`, `models.py`) and `networkx` graph analysis (`graph.py`, `graph_api.py`).
- `app/security/`: Secret redaction, GitHub URL/redirect validation, zip extraction bounds, prompt wrapping, headers, error hygiene.
- `app/llm/`: Provider adapters, fake provider, router, constrained prompts, deterministic verifier.
- `app/render/`: Offline AST docs (`offline.py`), Mermaid generators (`mermaid.py`), Markdown/JSON/HTML exporters (`export.py`).
- `app/db.py`, `migrations/`: Storage interface and initial Postgres schema.
- `app/quota.py`: Per-user daily standard job quota service.
- `public/`: Vanilla ES-module frontend (`index.html`, `css/app.css`, `js/*.js`, `mock/*.json`, `legacy/`).
- `tests/`: `unit/`, `contract/`, `property/`, `security/`, `integration/`, `e2e/`, `fixtures/`.
- `scripts/`: `verify_all.sh`, `smoke.sh`, `smoke_local.py`, `validate_mocks.py`.
- `loadtest/k6_load.js`: Open-model k6 load test script.
- `docs/`: `PROJECT_BRIEF.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `SLO.md`, `RUNBOOK.md`, `CURRENT_STATE.md`, `STRUCTURE.md`, `THIRD_PARTY.md`, `ACCEPTANCE_REPORT.md`, `openapi.yaml`, `schemas/`, `adr/`.
