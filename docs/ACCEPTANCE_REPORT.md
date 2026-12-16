# CodeScribe AI — Acceptance Report (Honest Snapshot)

**Branch:** `agent/c-main` (merged `origin/agent/b-backend` through `B-13`)
**Date:** 2026-12-16
**Status:** Budget guard triggered (`5%` model quota remaining) — v0.1 preview deployed; v1.0 release & Production env setup remain.

---

## Functional (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-01 | T0 | PASS | `tests/contract/test_quick_contract.py` (3 passed), `scripts/smoke.sh http://127.0.0.1:5056` (`SMOKE_EXIT: 0`) |
| AC-02 | T0 | PASS | `tests/unit/test_analysis.py` (`broken_file` fixture), `scripts/smoke.sh` |
| AC-03 | T0 | PASS | `tests/unit/test_graph.py`, `tests/property/test_graph_props.py` (2 passed) |
| AC-04 | T0 | PASS | `tests/unit/test_analysis.py` (`ambiguous_calls` fixture) |
| AC-05 | T1 | PARTIAL | `scripts/smoke.sh` standard-mode `/advance` loop passed with `CODESCRIBE_FAKE_LLM=1`; `tests/integration/test_pipeline.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-06 | T1 | PASS | `tests/unit/test_verifier.py` |
| AC-07 | T1 | PASS | `tests/unit/test_prompts.py`, `tests/unit/test_verifier.py` |
| AC-08 | T1 | PASS | `tests/unit/test_router.py` |
| AC-09 | T1 | PARTIAL | Cache module in `app/pipeline/cache.py`; `tests/integration/test_pipeline.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-10 | T1 | PARTIAL | `app/ingest/github.py` + `tests/security/test_ssrf_corpus.py` pass; `tests/integration/test_ingest_github_zip.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-11 | T1 | PARTIAL | `app/ingest/zip_upload.py` + `tests/security/test_archive_attacks.py` pass; `tests/integration/test_ingest_github_zip.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-12 | T0 | PASS | `scripts/smoke.sh` (`/api/jobs/{id}/export?format=json`), `tests/contract/test_quick_contract.py` |

## Auth (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-20 | T0 | PASS | `tests/security/test_auth.py` (9 passed: valid token, no token -> 401 `problem+json`, `/api/me` returns `sub`) |
| AC-21 | T0 | PASS | `tests/security/test_auth.py` (`azp` wrong-origin rejected with 401) |
| AC-22 | T1 | PARTIAL | `app/auth/__init__.py` & `app/routes.py` implemented; `tests/integration/test_auth_policy.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-23 | T1 | PARTIAL | `tests/security/test_redaction_xss_headers.py::test_ownership_isolation_returns_404_for_other_user` passes; `tests/integration/test_auth_policy.py` skipped |
| AC-24 | T1 | PARTIAL | Routes implemented in `app/routes.py`; DB row-count integration test skipped (`TEST_DATABASE_URL` unset) |
| AC-25 | T1 | PASS | `tests/security/test_auth.py` (`ENV=production` + `AUTH_MODE=dev` refuses to start) |

## API Quality (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-30 | T1 | PARTIAL | `app/idempotency.py` implemented; `tests/integration/test_api_quality.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-31 | T1 | PASS | `scripts/smoke.sh` (`X-Request-ID`, `RateLimit-*`, `application/problem+json`) |
| AC-32 | T1 | PARTIAL | `tests/contract/test_openapi_structure.py` passes; `spectral` & `schemathesis` not yet run locally |

## Security (Section 11)

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-40 | T0 | PASS | `tests/security/test_static_and_headers.py` (fixed `app/routes.py:37` `__import__("time")` -> `time.monotonic()`) |
| AC-41 | T1 | PASS | `tests/security/test_ssrf_corpus.py` (54+ hostile URLs, 10 redirect hops), `tests/security/test_archive_attacks.py` |
| AC-42 | T1 | PASS | `tests/security/test_redaction_and_prompt.py` |
| AC-43 | T1 | PASS | `tests/security/test_redaction_xss_headers.py`, `DOMPurify` + `marked` + Mermaid `securityLevel: 'strict'` in `public/` |
| AC-44 | T1 | PASS | `tests/security/test_static_and_headers.py`, CSP in `public/index.html` (CSP header gap in `app/security/headers.py` logged in `docs/HANDOFF_C_TO_B.md`) |
| AC-45 | T1 | PASS | `app/security/fingerprint.py` + `app/ratelimit.py` |
| AC-46 | T1 | PARTIAL | `.github/workflows/ci.yml` (14 SHA-pinned actions) & `.github/dependabot.yml` (14d cooldown) created; `pip-audit` currently flags `flask 3.1.0` (`HANDOFF_C_TO_B.md`); CI not yet run on GitHub |

## Reliability, Performance, AI Quality, Testing, Frontend, Deployment

| AC | Tier | Status | Evidence / Notes |
|---|---|---|---|
| AC-50 | T1 | PARTIAL | Lease logic in `app/pipeline/executor.py`; `tests/integration/test_pipeline.py` skipped (`TEST_DATABASE_URL` unset) |
| AC-51 | T2 | NOT DONE | `B-17` fault-injection crash-resume not yet implemented by Agent B |
| AC-52 | T1 | PASS | `tests/fixtures/repos/pathological/`, `tests/unit/test_analysis.py` |
| AC-53 | T2 | NOT DONE | `B-19` query-count budget tests not yet implemented by Agent B |
| AC-54 | T2 | NOT DONE | `loadtest/k6_load.js` skeleton present; k6 load test not yet executed |
| AC-55 | T1 | PASS | `ENABLE_AI=false` kill switch in `app/config.py` & `app/llm/router.py` |
| AC-56 | T2 | PASS | `docs/SLO.md`, `docs/RUNBOOK.md` |
| AC-60 | T2 | PASS | `tests/eval/test_eval.py` & `tests/eval/golden.json` (`eval` PASS in `verify_all.sh`) |
| AC-61 | T2 | PASS | `bench/run.py` & `bench/results/` merged from `agent/b-backend` |
| AC-62 | T2 | PASS | `docs/COST.md` merged from `agent/b-backend` |
| AC-70 | T1 | PASS | `tests/property/test_graph_props.py` (2 passed) |
| AC-71 | T2 | NOT DONE | `B-21` `mutmut` mutation testing not yet run |
| AC-72 | T1 | PASS | `.venv/Scripts/lint-imports.exe` (`Analyzed 81 files, 228 dependencies. Contracts: 3 kept, 0 broken.`) |
| AC-80 | T0 | PASS | `public/` (`unslop` UI) + 16 validated mock JSONs (`scripts/validate_mocks.py` 16/16) + `scripts/smoke.sh` |
| AC-81 | T1 | PARTIAL | CSS/ARIA/keyboard/360-768-1280px/themes implemented in `public/`; Playwright browser tests skipped (`playwright` not installed in `.venv`) |
| AC-82 | T1 | PARTIAL | `tests/e2e/test_smoke_ui.py` (`1 passed, 2 skipped` without Playwright); `scripts/smoke.sh` passed |
| AC-90 | T0 | PARTIAL | Vercel preview deployed (`https://codescribe-89785rzeb-avadutsakpal6428-7119s-projects.vercel.app`, `/api/health` 200, `/api/config` 200); Neon `DATABASE_URL` & Production env vars await human setup in Vercel dashboard |
| AC-91 | T0 | PASS | `secret-scan` in `scripts/verify_all.sh` PASS; `HISTORY_SECRET_HITS: 0` across full git history; `.env.example` complete (51 lines, all section 9 vars) |
| AC-92 | T2 | PARTIAL | `docs/ARCHITECTURE.md`, 9 ADRs (`docs/adr/001..009`), `docs/SLO.md`, `docs/RUNBOOK.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/STRUCTURE.md`, `docs/THIRD_PARTY.md`, `docs/ACCEPTANCE_REPORT.md` complete; `README.md` still needs final measured results table |
