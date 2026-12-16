# Current State (Verified Facts Only)

- **Branch**: `agent/b-backend` (pushed to `origin`; latest implementation commit is `2250f24`).
- **Implemented & Verified**:
  - AST-only analysis engine (`app/analysis/`), SCC condensation, dependency levels, PageRank, cycle & dead-code detection.
  - Security boundaries (`app/security/`): secret redaction, strict GitHub URL & redirect-hop validation, bounded zip extraction, random-delimiter prompt wrapping, security headers.
  - Clerk auth (`app/auth/`): networkless PEM verification (`CLERK_JWT_KEY`), JWKS fallback, `authorized_parties` enforcement, fail-closed `ENV=production` + `AUTH_MODE=dev` guard, `GET /api/config`, `GET /api/me`.
  - Frontend (`public/`): vanilla ES modules, mock mode (`?mock=1`), real API wiring, DOMPurify-sanitized Markdown, Mermaid `securityLevel: strict`, light/dark themes, keyboard tree nav.
  - LLM layer (`app/llm/`): Gemini/Groq/Cerebras/OpenRouter adapters (mock-tested), fake provider, router with circuit breaker/budgets/offline fallback, constrained JSON prompts, deterministic verifier.
  - OpenAPI 3.1 spec (`docs/openapi.yaml`) and JSON schemas (`docs/schemas/*.json`).
  - CI workflow (`.github/workflows/ci.yml`), Dependabot (14-day cooldown), `scripts/verify_all.sh`, `scripts/smoke.sh`, `scripts/smoke_local.py`, `scripts/validate_mocks.py`, `loadtest/k6_load.js`.
  - Backend T1 quality slices: GitHub/zip ingest, Postgres token-bucket/quota boundary, export bundles, `/api/status` metrics, fault injection, robustness/eval/query-budget tests, benchmark dry-run, `docs/B_REPORT.md`.
- **Not Yet Implemented / Deferred**:
  - A protected Vercel preview is Ready and Neon-backed `/api/health` passes through the protected `vercel curl` path; live production deployment, browser/k6 measurements, and mutation score remain unclaimed.
  - Hosted GitHub Actions run `49837443719` is green across all six jobs, including the API-prefixed OpenAPI 3.1 Schemathesis check.
  - Neon project initialization, migration, MCP registration, and migration/read smoke are complete; Clerk remains wired for this Flask/vanilla architecture, with production browser sign-in requiring a live authorized origin.
  - The normalized Postgres queue now claims dependency levels with `FOR UPDATE SKIP LOCKED`, persists symbol documents and job progress, and was verified by `python -m scripts.smoke_neon` against Neon.
