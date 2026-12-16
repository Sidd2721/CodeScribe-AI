# Current State (`agent/c-main` / `main`)

- **Live Production Deployment**: `https://codescribe-ai-pearl.vercel.app` (`Vercel` + `Neon Postgres` + `Clerk` `auth_mode=clerk`), verified with `scripts/smoke.sh https://codescribe-ai-pearl.vercel.app` (`/api/health` -> `200`, `db: ok`, `auth_mode: clerk`, `/api/config` -> `200`, quick paste -> tree -> symbol -> diagram -> insights -> export).
- **Hosted CI (`GitHub Actions`)**: Green workflow run `49846379168` on `main` across all 6 jobs (`integration` with Postgres 16, `api-spec-and-fuzz` with Spectral + live Schemathesis, `unit-contract-property-security`, `security-and-sbom`, `lint-and-typecheck`, `architecture`).
- **Local Verification (`scripts/verify_all.sh` + `tests/e2e` + Docker Postgres 16)**:
  - `unit`: 68 passed (`test_analysis`, `test_graph`, `test_health`, `test_prompts`, `test_router`, `test_security_basic`, `test_verifier`, `test_auth_db`, `test_mutation_kills`, `test_routes_validation`)
  - `integration`: 20 passed against `postgres:16-alpine` (`TEST_DATABASE_URL`)
  - `contract`: 3 passed; `property`: 6 passed; `security`: 106 passed (`0 xfailed`); `eval`: 1 passed (30/30 golden symbols); `e2e`: 5 passed (Playwright Chromium)
  - `architecture` (`lint-imports`): 3 contracts kept, 0 broken
  - `ruff`, `mypy --ignore-missing-imports`, `spectral`, `pip-audit -r requirements.txt`, `secret-scan`, `validate_mocks.py` (16/16): PASS
- **Mutation Testing (`B-21`)**: `mutmut==3.8.0` in Linux container (`pyproject.toml`) achieved **`71.4%`** (`1,190 / 1,666` killed; `docs/MUTATION.md`).
- **Performance & Benchmark (`C-12`, `C-13`)**:
  - `k6` open-model load test (`2,157` reqs, `39.52 req/s`, `0.00%` error rate, `p50=4.03ms`, `p95=13.95ms`, `p99=31.90ms`) and `cProfile` O(1) optimizations (`2.02x` synthetic, `3.06x` `pytest` repo) recorded in `docs/PERFORMANCE.md`.
  - Real GitHub zipball benchmark (`bench/run.py`) and eval metrics recorded in `docs/COST.md` and `README.md`.

## Remaining Optional / Deferred Notes
- `C-15` (Optional T3: Clerk deletion webhook, OpenTelemetry export, OpenSSF Scorecard badge) remains intentionally deferred.
- Live Clerk interactive sign-in uses the configured development instance (`pk_test_...`) and requires no paid LLM keys (`ENABLE_AI=true` falls back cleanly to offline docs until provider keys are added in Vercel).
