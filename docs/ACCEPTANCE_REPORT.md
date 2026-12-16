# CodeScribe AI — Acceptance Report (Verified Release Snapshot)

**Branch:** `agent/c-main` / `main` (merged `origin/agent/b-backend` through `B-23` + `2250f24`)
**Date:** 2026-12-16
**Live Production URL:** `https://codescribe-ai-pearl.vercel.app`
**Status:** Release ready (`v0.1` / `v1.0`) — hosted GitHub Actions CI green (`49846379168`), Vercel Production + Neon Postgres + Clerk auth verified live.

---

## Functional (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-01 | T0 | PASS | `tests/contract/test_quick_contract.py` (3 passed), `scripts/smoke.sh https://codescribe-ai-pearl.vercel.app` |
| AC-02 | T0 | PASS | `tests/unit/test_analysis.py` (`broken_file` fixture), `scripts/smoke.sh` |
| AC-03 | T0 | PASS | `tests/unit/test_graph.py`, `tests/property/test_graph_props.py` (2 passed) |
| AC-04 | T0 | PASS | `tests/unit/test_analysis.py` (`ambiguous_calls` fixture) |
| AC-05 | T1 | PASS | `scripts/smoke.sh http://127.0.0.1:5069` (`CODESCRIBE_FAKE_LLM=1`), `tests/integration/test_pipeline.py` (20 integration tests passed locally in Docker Postgres 16 and in CI `49846379168`) |
| AC-06 | T1 | PASS | `tests/unit/test_verifier.py` + `tests/unit/test_mutation_kills.py` |
| AC-07 | T1 | PASS | `tests/unit/test_prompts.py`, `tests/unit/test_verifier.py` |
| AC-08 | T1 | PASS | `tests/unit/test_router.py` (5 passed) |
| AC-09 | T1 | PASS | `app/pipeline/cache.py`, `tests/integration/test_pipeline.py` (passed in Postgres 16 + CI) |
| AC-10 | T1 | PASS | `app/ingest/github.py`, `app/security/zipfiles.py` (fixed real GitHub zipball dir entry handling), `tests/integration/test_ingest_github_zip.py` |
| AC-11 | T1 | PASS | `app/ingest/zip_upload.py`, `tests/security/test_archive_attacks.py`, `tests/integration/test_ingest_github_zip.py` |
| AC-12 | T0 | PASS | `scripts/smoke.sh https://codescribe-ai-pearl.vercel.app` (`/api/jobs/{id}/export?format=json`), `tests/integration/test_export.py` |

## Auth (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-20 | T0 | PASS | `tests/security/test_auth.py` (9 passed: valid RS256 token, missing/expired/tampered -> 401 `problem+json`, `/api/me` returns `sub`) |
| AC-21 | T0 | PASS | `tests/security/test_auth.py` (`azp` wrong-origin rejected with 401); `CLERK_AUTHORIZED_PARTIES` configured on Vercel |
| AC-22 | T1 | PASS | `tests/integration/test_auth_policy.py` (passed against Postgres 16 + CI), `tests/unit/test_auth_db.py` (6 passed) |
| AC-23 | T1 | PASS | `tests/security/test_redaction_xss_headers.py::test_ownership_isolation_returns_404_for_other_user`, `tests/integration/test_auth_policy.py` |
| AC-24 | T1 | PASS | `tests/integration/test_auth_policy.py` (`GET /api/me/export`, `DELETE /api/me/data` DB row-count checks) |
| AC-25 | T1 | PASS | `tests/security/test_auth.py` (`ENV=production` + `AUTH_MODE=dev` refuses to start); live prod runs `ENV=production`, `AUTH_MODE=clerk` |

## API Quality (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-30 | T1 | PASS | `app/idempotency.py`, `tests/integration/test_api_quality.py` (passed in Postgres 16 + CI) |
| AC-31 | T1 | PASS | `scripts/smoke.sh https://codescribe-ai-pearl.vercel.app` (`X-Request-ID`, `RateLimit-*`, `ETag`, `application/problem+json`) |
| AC-32 | T1 | PASS | `spectral lint docs/openapi.yaml` (0 errors), `tests/contract/test_openapi_structure.py`, CI `api-spec-and-fuzz` live Schemathesis OpenAPI 3.1 (0 server errors) |

## Security (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-40 | T0 | PASS | `tests/security/test_static_and_headers.py` (AST-only static scan, no `eval`/`exec`/`subprocess`) |
| AC-41 | T1 | PASS | `tests/security/test_ssrf_corpus.py`, `tests/security/test_archive_attacks.py` (43 archive/security tests passed) |
| AC-42 | T1 | PASS | `tests/security/test_redaction_and_prompt.py` |
| AC-43 | T1 | PASS | `tests/security/test_redaction_xss_headers.py`, `DOMPurify` + `marked` + Mermaid `securityLevel: 'strict'`, Playwright XSS neutralization verified locally and on live production |
| AC-44 | T1 | PASS | `tests/security/test_static_and_headers.py`, CSP in `public/index.html` |
| AC-45 | T1 | PASS | `app/security/fingerprint.py`, `app/ratelimit.py`, `tests/integration/test_ratelimit.py` |
| AC-46 | T1 | PASS | `.github/workflows/ci.yml` (SHA-pinned actions, green run `49846379168`), `.github/dependabot.yml` (14d cooldown), `pip-audit -r requirements.txt` (0 vulnerabilities), `bandit -r app -ll`, CycloneDX SBOM artifact |

## Reliability, Performance, AI Quality, Testing, Frontend, Deployment

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-50 | T1 | PASS | Lease logic in `app/pipeline/executor.py` + `app/db.py`, `tests/integration/test_pipeline.py` |
| AC-51 | T2 | PASS | `tests/integration/test_crash_resume.py` (2 passed in Postgres 16 + CI) |
| AC-52 | T1 | PASS | `tests/fixtures/repos/pathological/`, `tests/unit/test_analysis.py` |
| AC-53 | T2 | PASS | `tests/integration/test_query_budget.py` (1 passed in Postgres 16 + CI) |
| AC-54 | T2 | PASS | `loadtest/k6_load.js` executed via `grafana/k6 v2.4.0` (`2,157` reqs, `39.52 req/s`, `0.00%` error rate, `p50=4.03ms`, `p95=13.95ms`, `p99=31.90ms`) + `cProfile` optimizations (`2.02x` synthetic, `3.06x` `pytest` repo) in `docs/PERFORMANCE.md` |
| AC-55 | T1 | PASS | `ENABLE_AI=false` kill switch in `app/config.py` & `app/llm/router.py` |
| AC-56 | T2 | PASS | `docs/SLO.md`, `docs/RUNBOOK.md` |
| AC-60 | T2 | PASS | `tests/eval/test_eval.py` (`30` golden symbols, `valid_rate=1.0000`, `mean_grounding=1.0000`, `invented_rate=0.0000`) |
| AC-61 | T2 | PASS | `bench/run.py` executed against 5 pinned GitHub repos (`bench/results/20261216-160715.{json,md}`) |
| AC-62 | T2 | PASS | `docs/COST.md` updated with measured eval/fake/benchmark accounting (live paid LLM keys intentionally not used) |
| AC-70 | T1 | PASS | `tests/property/` (6 passed) |
| AC-71 | T2 | PASS | `mutmut==3.8.0` in Linux container (`pyproject.toml`): **`71.4%`** (`1,190 / 1,666` killed) across `app/analysis/*.py` & `app/llm/verifier.py` (`docs/MUTATION.md`) |
| AC-72 | T1 | PASS | `lint-imports` (`Analyzed 82 files, 240 dependencies. Contracts: 3 kept, 0 broken.`) |
| AC-80 | T0 | PASS | `public/` SPA + 16 validated mock JSONs (`scripts/validate_mocks.py` 16/16) |
| AC-81 | T1 | PASS | `tests/e2e/test_smoke_ui.py` + `tests/e2e/test_browser_smoke.py` (`5 passed` in Chromium) + live Vercel browser verification |
| AC-82 | T1 | PASS | `tests/e2e/` (`5 passed`), `scripts/smoke.sh https://codescribe-ai-pearl.vercel.app` |
| AC-90 | T0 | PASS | Live Vercel Production (`https://codescribe-ai-pearl.vercel.app`, `/api/health` 200 `db: ok`, `auth_mode: clerk`, `/api/config` 200, `scripts/smoke.sh` passed) |
| AC-91 | T0 | PASS | `secret-scan` PASS locally and in CI; `.env.example` complete |
| AC-92 | T2 | PASS | `README.md`, `docs/ARCHITECTURE.md`, 9 ADRs (`docs/adr/0001..0009`), `docs/SLO.md`, `docs/RUNBOOK.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/PERFORMANCE.md`, `docs/COST.md`, `docs/MUTATION.md`, `docs/STRUCTURE.md`, `docs/THIRD_PARTY.md`, `docs/ACCEPTANCE_REPORT.md` |
