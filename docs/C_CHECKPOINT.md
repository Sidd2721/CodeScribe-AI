# Agent C checkpoint — verified current state

This checkpoint is maintained against the shared `agent/b-backend` checkout.

## Status

- Done: C-01, C-03, C-04, C-05, C-08, C-11, C-14.
- Partial: C-02, C-06, C-09, C-10, C-12, C-13, C-16.
- Not done/deferred: C-07 live deployment, C-15 optional integrations.

The backend audit is available at [B_REPORT.md](B_REPORT.md). The latest full
local run is `150 passed, 1 skipped`; Ruff, mypy, import-linter, Bandit,
pip-audit, browser smoke, mock validation, local smoke, and the benchmark
dry-run also pass.

## C task evidence

| Task | Current evidence | Remaining condition |
|---|---|---|
| C-01 | Repo structure, env example, Makefile, architecture rules and docs exist | None known |
| C-02 | `api/index.py`, `vercel.json`, local Flask smoke, and Neon-backed app smoke exist | Vercel preview and live `/api/health` still require Vercel authorization |
| C-03 | Clerk JWT/security tests pass; current ClerkJS loader is integrated | Browser sign-in needs a live configured origin |
| C-04 | Mock UI and 8/8 fixture validation pass | Manual visual/browser walk remains external-tool work |
| C-05 | `scripts/smoke_local.py` passes; CI workflow is present | Run the complete CI matrix on GitHub |
| C-06 | Real API modules attach fresh tokens, poll advance, render problem JSON; local smoke passes | Browser verification against a running server remains |
| C-07 | Not claimed | Requires Vercel authorization/env configuration and a live URL |
| C-08 | `pytest tests/security -q` -> 63 passed; threat model exists | None known for covered corpus |
| C-09 | SHA-pinned workflow, Dependabot, Spectral/Schemathesis steps committed | Green hosted workflow run is still required |
| C-10 | B self-audit exists; B-01/B-05/B-06/B-11 now have live or local evidence | B-08 tooling/runtime and B-21 mutation score remain partial in B_REPORT |
| C-11 | `pytest tests/e2e/test_browser_smoke.py -q` -> 2 passed; covers mock UI/XSS and signed-in fake-provider real API flow | None known for the covered browser smoke |
| C-12 | k6 open-model script exists | k6 binary and measured capacity run unavailable locally |
| C-13 | Eval gate, benchmark dry-run and `docs/COST.md` exist | Real network benchmark/live cost measurements are not claimed |
| C-14 | README, C4 architecture, 9 ADRs, SLO, runbook, structure and acceptance docs exist | Keep docs synchronized with deployment evidence |
| C-15 | Optional | Clerk webhook, OpenTelemetry and Scorecard remain intentionally deferred |
| C-16 | Acceptance docs are updated honestly | Live deploy, CI, and final release tag remain |

## Mock-mode checklist

- [x] Paste/GitHub/zip source tabs and quick/standard controls.
- [x] Progress, tree, symbol docs, grounding badge, evidence and diagrams.
- [x] Insights, history, export, status, theme toggle and keyboard navigation.
- [x] Error simulator and RFC 9457 problem rendering.
- [x] `scripts/validate_mocks.py` validates 8/8 fixtures.

## Open risks

- Live Vercel deployment is not claimed because no Vercel authorization or
  production deployment action was supplied in the repository workflow.
- Local optional tool installation is constrained by package-index/network
  access; CI must run mypy, import-linter, pip-audit, Spectral, Schemathesis,
  mutmut, Playwright and k6.
- The current Neon database boundary is wired and migrated. A live disposable
  standard-job smoke verified normalized symbol persistence, lease-based
  advancement, completion, and deletion cleanup.
