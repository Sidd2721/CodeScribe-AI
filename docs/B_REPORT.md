# Agent B self-audit

This report is intentionally evidence-based. It describes the current
`agent/b-backend` checkout, not an imagined production deployment.

## Final command evidence

| Command | Result |
|---|---|
| `pytest tests/unit -q` | 56 passed |
| `pytest tests/integration -q` | 19 passed |
| `pytest tests/contract -q` | 3 passed |
| `pytest tests/property -q` | 6 passed |
| `pytest tests/security -q` | 63 passed |
| `pytest tests/eval -q` | 1 passed; 30 golden symbols |
| `ruff check --no-cache app tests scripts bench` | All checks passed |
| `scripts/validate_mocks.py` | 8/8 fixtures passed |
| `scripts/smoke_local.py` | SMOKE_LOCAL PASSED |
| `bench/run.py --dry-run` | exit 0; five result rows and JSON/Markdown artifacts |
| Neon migration/read smoke | `neon-migration-ok`; credentials were not printed |
| `lint-imports`, `mypy`, `pip-audit`, Spectral, Schemathesis, mutmut | Not runnable in this local venv; required tools are pinned for CI, and blockers are recorded below |

## Task matrix

| Task | Status | Evidence | Known gap / shortcut |
|---|---|---|---|
| B-01 | partial | `tests/unit/test_health.py` passes | Live cross-process curl is unavailable in the managed host namespace. |
| B-02 | done | `tests/unit/test_security_basic.py`; `tests/security` 63 passed | None known in the bounded, memory-only archive path. |
| B-03 | done | `tests/unit/test_analysis.py` 7 passed; property/robustness suite | AST-only, per-file isolation verified. |
| B-04 | done | graph unit/property tests; 6 property tests | None known for covered fixtures. |
| B-05 | partial | contract suite 3 passed; mock schemas and local smoke passed | Postgres-backed quick result persistence is a result envelope rather than fully normalized symbol rows. |
| B-06 | partial | Neon migration and live table smoke; local auth/db tests | Required `TEST_DATABASE_URL` integration run is not available; retention cleanup and full normalized job lifecycle remain incomplete. |
| B-07 | done | `tests/integration/test_auth_policy.py`; ownership/erase tests | Postgres row-count verification still needs CI database service. |
| B-08 | partial | OpenAPI structural contract tests | Spectral and Schemathesis were unavailable locally; CI workflow contains their steps. |
| B-09 | done | router/provider unit tests | Provider usage counters are primarily in-process; durable usage aggregation needs further production wiring. |
| B-10 | done | prompt/verifier unit tests; security redaction tests | None known for the tested fallback/verifier cases. |
| B-11 | partial | pipeline integration tests 2 passed; crash-resume tests 2 passed | Current executor is in-memory and per-process; production `FOR UPDATE SKIP LOCKED` worker implementation is not complete. |
| B-12 | done | API-quality integration tests 4 passed | Idempotency store is in-memory unless the normalized Postgres implementation is completed. |
| B-13 | done | ingest integration 3 passed; security SSRF/archive suite | GitHub fixture override is restricted to local mode. |
| B-14 | done | rate-limit integration 3 passed; atomic Neon store methods; live migration | In-memory fallback remains intentionally non-durable for local mode. |
| B-15 | done | export integration 1 passed | Markdown/HTML downloads are ZIP bundles as required; JSON remains a single file. |
| B-16 | done | status integration 1 passed; `llm_calls` SQL writer | Neon job latency percentiles are currently conservative zeros because jobs do not store request latency. |
| B-17 | done | crash-resume integration 2 passed | Fault injection is test-only and not enabled in production. |
| B-18 | done | property suite 6 passed | Randomized examples are bounded for CI runtime. |
| B-19 | done | query-budget integration 1 passed; `docs/PERFORMANCE.md`; indexes/migration | Counting-store guard is local; run EXPLAIN against deployment before capacity claims. |
| B-20 | done | eval suite 1 passed; 30 golden symbols and thresholds | Golden set is synthetic fixture-derived facts; live LLM mode remains opt-in. |
| B-21 | partial | `docs/MUTATION.md`; mutmut pinned in dev requirements | Local package-index DNS prevented installation/execution, so no mutation score is claimed. |
| B-22 | done | dry-run exit 0; `bench/results/20261216-142918.*` | Dry-run produces planned rows; real network benchmark requires a permitted outbound environment. |
| B-23 | done | this report; matrix matches `docs/TASKS_B.md` checkboxes | This report does not hide the partial items above. |

## Main known production risks

1. Run the integration suite with a disposable `TEST_DATABASE_URL` and verify
   normalized `symbols`, `edges`, lease claiming, retention, and export/erase
   row counts.
2. Install the pinned CI tools and run import-linter, mypy, pip-audit,
   Spectral, Schemathesis, mutmut, and Playwright in CI.
3. Complete the Vercel deployment and run the live smoke script against the
   production preview with Clerk and Neon environment variables set in the
   hosting platform.

No credentials, source secrets, or database connection strings are stored in
this report or in Git.
