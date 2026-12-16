# Current State (`agent/c-main`)

- **Integrated Backend (Agent B `B-01..B-13`)**: AST analysis, NetworkX graph/SCC/PageRank, offline docs & Mermaid renderers, DB pool & migrations, auth policy & quota, OpenAPI 3.1 (`docs/openapi.yaml`), LLM providers/router/verifier/fake-LLM, pipeline executor/cache, GitHub/zip ingest, idempotency, rate limiter.
- **Agent C Deliverables**:
  - `C-01` Repo restructure, `.env.example`, `.importlinter` (3/3 contracts kept), `Makefile`, `AGENTS.md`, `ruff.toml`, `docs/THIRD_PARTY.md`.
  - `C-02` Vercel config (`api/index.py`, `vercel.json`, `render.yaml`, `docs/DEPLOYMENT.md`) + live preview deployed (`https://codescribe-89785rzeb-avadutsakpal6428-7119s-projects.vercel.app`, `/api/health` 200, `/api/config` 200).
  - `C-03` Clerk auth (`app/auth/__init__.py`, `app/auth/routes.py`, `public/js/auth.js`, `tests/security/test_auth.py` 9/9 passed).
  - `C-04` / `C-06` `unslop`-guided frontend (`public/`), 16 schema-validated mock fixtures, real-API integration.
  - `C-05` `scripts/verify_all.sh`, `scripts/smoke.sh` (passed locally against port 5056), `scripts/validate_mocks.py` (16/16).
  - `C-08` Security suite (`tests/security/`, `docs/SECURITY.md`, `SECURITY.md`).
  - `C-09` SHA-pinned GitHub Actions CI (`.github/workflows/ci.yml`) & Dependabot (`.github/dependabot.yml`).
  - `C-11` E2E smoke test (`tests/e2e/test_smoke_ui.py` — 1 passed, 2 skipped without Playwright).
  - `C-14` `docs/ARCHITECTURE.md`, 9 ADRs (`docs/adr/001..009`), `docs/SLO.md`, `docs/RUNBOOK.md`, `docs/STRUCTURE.md`, `docs/ACCEPTANCE_REPORT.md`.

## Remaining Blockers / Next Steps
1. **Human / Vercel Dashboard**: Add Production & Preview env vars (`DATABASE_URL`, `CLERK_*`, LLM keys, `IP_HASH_SALT`, etc.), disable or bypass Deployment Protection for `smoke.sh` if testing externally, and provide `TEST_DATABASE_URL` to run `tests/integration`.
2. **Agent B (`docs/HANDOFF_C_TO_B.md`)**:
   - Bump `Flask==3.1.0` -> `Flask==3.1.3` in `requirements.txt` (`pip-audit`).
   - Fix `tests/unit/test_auth_db.py` (`/api/me/private-check` 404).
   - Fix `ruff` & `mypy` errors in B-owned files (`app/analysis/`, `app/__init__.py`, etc.).
   - Finish `B-14..B-23` (exports, status metrics, fault-injection crash-resume, query budget, eval harness, mutmut, bench).
3. **Agent C (after B finishes & Vercel env vars set)**:
   - Run `verify_all.sh` green, run `smoke.sh` on live URL, tag `v0.1` then `v1.0`, run k6 (`C-12`), update `README.md` & `docs/COST.md`.
