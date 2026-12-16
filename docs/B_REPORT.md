# Agent B self-audit

Date: 2026-12-16

The backend ledger is complete through B-23. The table below mirrors
`docs/TASKS_B.md`; partial tasks are intentionally not presented as complete.

| Task | Status | Final evidence | Known gap |
|---|---|---|---|
| B-01 | partial | `.venv\\Scripts\\python.exe -m pytest tests/unit/test_health.py -q` -> 3 passed; default Flask CLI plus curl on port 5002 returned health 200 `application/json` and unknown-route 404 `application/problem+json`; fresh literal port-5000 run again reported Flask listening while normal and elevated curl returned `curl: (28) Failed to connect`; read-only TCP inspection found an existing `python.exe` listener (PID 33624) | Port 5000 is occupied/inaccessible in the managed host; the unknown listener was not terminated. The exact port-5000 acceptance remains unproven. |
| B-02 | done | `pytest tests/unit/test_security_basic.py -q` -> 26 passed | C-owned security suite is a later integration concern. |
| B-03 | done | `pytest tests/unit/test_analysis.py -q` -> 7 passed | None known in the acceptance scope. |
| B-04 | done | graph + property command -> 5 passed | None known in the acceptance scope. |
| B-05 | done | `pytest tests/contract -q` -> 3 passed in 2.41s | Auth/database/quota dependencies are tracked; contract coverage is green. |
| B-06 | done | `pytest tests/integration -q` with disposable Neon `codescribe_test` via `TEST_DATABASE_URL` -> 20 passed; supplemental Neon smoke -> `neon-standard-smoke ok 3 1 3` | The test database is disposable project infrastructure and must be retained or recreated for future live reruns. |
| B-07 | done | `pytest tests/integration/test_auth_policy.py -q` -> 2 passed | None known in the acceptance scope. |
| B-08 | done | Spectral 6.17.1 with root `.spectral.yaml` -> no error-severity results; contract suite -> 3 passed; live Schemathesis 3.38.5 against Flask -> 17/17 `not_a_server_error` checks passed and API probing succeeded | The installed CLI uses `--base-url`; managed port 5000 is reserved, so the live HTTP run used port 5002. |
| B-09 | done | `pytest tests/unit/test_router.py -q` -> 5 passed | Live provider calls are intentionally disabled. |
| B-10 | done | verifier + prompt tests -> 6 passed | None known in the acceptance scope. |
| B-11 | done | `pytest tests/integration/test_pipeline.py -q` -> 2 passed; normalized Postgres lease implementation is now committed | Live Neon smoke is supplemental; the acceptance suite remains deterministic in-memory coverage. |
| B-12 | done | API-quality tests -> 4 passed | None known in the acceptance scope. |
| B-13 | done | ingest tests -> 3 passed | External GitHub behavior is covered through the local fixture override. |
| B-14 | done | rate-limit tests -> 3 passed | Postgres path is wired and requires a configured database for live execution. |
| B-15 | done | export test -> 1 passed | HTML/Markdown bundles are generated from analyzed facts, not raw source. |
| B-16 | done | status test -> 1 passed | Cost is an estimate based on provider token-rate constants. |
| B-17 | done | crash-resume tests -> 2 passed | Fault injection is test-only behavior. |
| B-18 | done | property suite -> 6 passed | Hypothesis bounds are intentionally finite for CI runtime. |
| B-19 | done | query-budget test -> 1 passed | EXPLAIN statements are documented targets; no live Neon plan was captured. |
| B-20 | done | evaluation suite -> 1 passed (30 golden symbols) | Corpus is deterministic/fake-provider; live evaluation is optional and was not run. |
| B-21 | partial | Pinned Linux Docker run with `mutmut==3.8.0` and the analysis/graph/robustness-property/verifier selection generated 1,672 mutants: 811 killed / 1,507 tested = 53.88%; 696 survived, 165 had no tests, and no timeouts or suspicious mutants were reported | The 70% target was not reached; native Windows execution requires WSL, and the remaining survivor/no-test gap needs more targeted tests. |
| B-22 | done | benchmark dry-run exited 0 and wrote JSON/Markdown artifacts for five pinned repositories | Dry-run records planned fake-provider work, not real repository timings. |
| B-23 | done | This report and the mirrored ledger evidence | The partial/blocked items above remain open honestly. |

## Final acceptance rerun summary

The final matrix reran the available pytest accepts: B-01 (3), B-02 (26),
B-03 (7), B-04 (5), B-05 (3), B-06 (20 integration tests against `TEST_DATABASE_URL`), B-07 (2), B-09 (5), B-10 (6),
B-11 (2), B-12 (4), B-13 (3), B-14 (3), B-15 (1), B-16 (1), B-17 (2),
B-18 (6), B-19 (1), and B-20 (1); all passed. The supplemental Neon smoke
returned `neon-standard-smoke ok 3 1 3`, and the Postgres integration
acceptance used the disposable `TEST_DATABASE_URL` database. Spectral lint completed with no
error-severity results under the root `.spectral.yaml`, and live Schemathesis
reported 17/17 zero-5xx checks over the equivalent port-5002 HTTP harness.
The B-22 dry-run was rerun with workspace ACL
elevation and exited 0, writing the expected artifacts. B-01's live curl smoke
and B-21 remains partial at a measured 53.88% mutation score. Port 5000
itself is reserved by the managed host, so the B-08 live run used port 5002.

The staged-secret check was clean before every Agent B commit. No force-pushes
were used.
