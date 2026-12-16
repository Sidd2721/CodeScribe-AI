# Current State (Verified Facts Only)

- **Branch**: `agent/c-main` (merged `agent/b-backend` through `6884be3`, covering B-01..B-10).
- **Implemented & Verified**:
  - AST-only analysis engine (`app/analysis/`), SCC condensation, dependency levels, PageRank, cycle & dead-code detection.
  - Security boundaries (`app/security/`): secret redaction, strict GitHub URL & redirect-hop validation, bounded zip extraction, random-delimiter prompt wrapping, security headers.
  - Clerk auth (`app/auth/`): networkless PEM verification (`CLERK_JWT_KEY`), JWKS fallback, `authorized_parties` enforcement, fail-closed `ENV=production` + `AUTH_MODE=dev` guard, `GET /api/config`, `GET /api/me`.
  - Frontend (`public/`): vanilla ES modules, mock mode (`?mock=1`), real API wiring, DOMPurify-sanitized Markdown, Mermaid `securityLevel: strict`, light/dark themes, keyboard tree nav.
  - LLM layer (`app/llm/`): Gemini/Groq/Cerebras/OpenRouter adapters (mock-tested), fake provider, router with circuit breaker/budgets/offline fallback, constrained JSON prompts, deterministic verifier.
  - OpenAPI 3.1 spec (`docs/openapi.yaml`) and JSON schemas (`docs/schemas/*.json`).
  - CI workflow (`.github/workflows/ci.yml`), Dependabot (14-day cooldown), `scripts/verify_all.sh`, `scripts/smoke.sh`, `scripts/smoke_local.py`, `scripts/validate_mocks.py`, `loadtest/k6_load.js`.
- **Not Yet Implemented / Deferred**:
  - B-11..B-23 (resumable Postgres `advance` pipeline, `Idempotency-Key`/`ETag` middleware, GitHub/zip ingest routes, Postgres rate limiter, `.zip` Markdown bundle export, `/api/status`, fault injection, eval harness, mutmut, bench).
  - Live Vercel + Neon Postgres deployment (`DATABASE_URL`, `TEST_DATABASE_URL`, `CLERK_*` production env vars not yet provisioned in this environment).
