# Agent B self-audit

Date: 2026-12-16

The backend ledger is complete through B-23. The table below mirrors
`docs/TASKS_B.md`; partial tasks are intentionally not presented as complete.

| Task | Status | Final evidence | Known gap |
|---|---|---|---|
| B-01 | partial | `pytest tests/unit/test_health.py -q` -> 3 passed | Live Flask/curl smoke is blocked by the managed host's isolated localhost network namespace. |
| B-02 | done | `pytest tests/unit/test_security_basic.py -q` -> 26 passed | C-owned security suite is a later integration concern. |
| B-03 | done | `pytest tests/unit/test_analysis.py -q` -> 7 passed | None known in the acceptance scope. |
| B-04 | done | graph + property command -> 5 passed | None known in the acceptance scope. |
| B-05 | partial | `pytest tests/contract -q` -> 3 passed | Clean-branch route smoke remains coupled to the shared auth/database integration. |
| B-06 | partial | `pytest tests/unit/test_auth_db.py -q` -> 6 passed | `TEST_DATABASE_URL` is unset; live Neon/Postgres acceptance was not run. |
| B-07 | done | `pytest tests/integration/test_auth_policy.py -q` -> 2 passed | None known in the acceptance scope. |
| B-08 | partial | Structural contract validation passed (3 tests) | Spectral and Schemathesis executables are unavailable, so their lint/live checks have no result. |
| B-09 | done | `pytest tests/unit/test_router.py -q` -> 5 passed | Live provider calls are intentionally disabled. |
| B-10 | done | verifier + prompt tests -> 6 passed | None known in the acceptance scope. |
| B-11 | done | `pytest tests/integration/test_pipeline.py -q` -> 2 passed | In-memory executor is the deterministic local implementation; live SQL lease behavior needs Neon. |
| B-12 | done | API-quality tests -> 4 passed | None known in the acceptance scope. |
| B-13 | done | ingest tests -> 3 passed | External GitHub behavior is covered through the local fixture override. |
| B-14 | done | rate-limit tests -> 3 passed | Postgres path is wired and requires a configured database for live execution. |
| B-15 | done | export test -> 1 passed | HTML/Markdown bundles are generated from analyzed facts, not raw source. |
| B-16 | done | status test -> 1 passed | Cost is an estimate based on provider token-rate constants. |
| B-17 | done | crash-resume tests -> 2 passed | Fault injection is test-only behavior. |
| B-18 | done | property suite -> 6 passed | Hypothesis bounds are intentionally finite for CI runtime. |
| B-19 | done | query-budget test -> 1 passed | EXPLAIN statements are documented targets; no live Neon plan was captured. |
| B-20 | done | evaluation suite -> 1 passed (30 golden symbols) | Corpus is deterministic/fake-provider; live evaluation is optional and was not run. |
| B-21 | partial | `mutmut run` unavailable; blocker recorded in `docs/MUTATION.md` | No mutation score can be claimed until CI or an environment with mutmut runs it. |
| B-22 | done | benchmark dry-run exited 0 and wrote JSON/Markdown artifacts for five pinned repositories | Dry-run records planned fake-provider work, not real repository timings. |
| B-23 | done | This report and the mirrored ledger evidence | The partial/blocked items above remain open honestly. |

## Final acceptance rerun summary

The final matrix reran the available pytest accepts: B-01 (3), B-02 (26),
B-03 (7), B-04 (5), B-05 (3), B-06 (6), B-07 (2), B-09 (5), B-10 (6),
B-11 (2), B-12 (4), B-13 (3), B-14 (3), B-15 (1), B-16 (1), B-17 (2),
B-18 (6), B-19 (1), and B-20 (1); all passed. The B-22 dry-run was rerun
with the workspace ACL elevation and exited 0, writing the expected artifacts.
B-08's missing Spectral/Schemathesis tools and B-21's missing mutmut command
remain environment blockers; B-01's live curl smoke remains namespace-blocked.

The staged-secret check was clean before every Agent B commit. No force-pushes
were used.
