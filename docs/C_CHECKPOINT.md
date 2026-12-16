# Agent C Checkpoint

## Current Status
- Active branch: `agent/c-main`
- Worktree: `C:\Users\avadu\OneDrive\Desktop\codescribe-ai-c`
- Completed: C-01, C-03, C-04, C-05, C-08, C-10, C-14.
- Partial: C-02 (awaiting Vercel + Neon env), C-06 (quick-mode verified; B-11..B-16 pending), C-09 (CI pushed, awaiting runner), C-11 (`tests/e2e/test_browser_smoke.py` written, needs `playwright`), C-12 (`loadtest/k6_load.js` written, needs `k6`), C-16 (`docs/ACCEPTANCE_REPORT.md` written; `v1.0` tag deferred until B-11..B-23 & live deploy).

## Agent B Completeness Audit (C-10)
- Done (`[x]`): B-02, B-03, B-04, B-07, B-09, B-10.
- Partial (`[~]`): B-01 (local curl isolated), B-05 (done in-memory), B-06 (`TEST_DATABASE_URL` unset), B-08 (`docs/openapi.yaml` structural check passed; spectral/schemathesis in CI).
- Not Started (`[ ]`): B-11 (T1 pipeline), B-12 (T1 API quality), B-13 (T1 GitHub/zip ingest), B-14 (T1 rate limit), B-15 (T1 zip export), B-16 (T1 `/api/status`), B-17 (T1 fault injection), B-18 (T1 property), B-19 (T2 query budget), B-20 (T2 eval), B-21 (T2 mutmut), B-22 (T2 bench), B-23 (T1 `docs/B_REPORT.md`).

## Mock Mode Checklist (C-04)
- [x] Analyze screen: Paste / GitHub URL / Zip tabs, Quick/Standard mode selector, privacy notice, sample code loader
- [x] Progress card: stage, progress bar, cache hits, degraded count, provider breakdown
- [x] Workspace: searchable tree, keyboard Up/Down nav, doc panel (DOMPurify-sanitized Markdown), grounding badge, verifier issues, evidence strip, export buttons (MD/JSON/HTML)
- [x] Diagrams: architecture / callflow / class selector, Mermaid `securityLevel: strict`, raw source toggle
- [x] Insights: coverage before/after, central symbols, entry points, cycles, dead-code candidates, complexity hotspots
- [x] History & Privacy: job list, open/delete, Export My Data, Erase My Data
- [x] Status: `/api/health` and `/api/status` 24h metrics
- [x] Header: auth badge, sign-in/sign-out, light/dark theme toggle
- [x] Error states: all 16 RFC 9457 error codes wired via `ApiProblemError` + mock simulator
- [x] Schema validation of `public/mock/*.json` against `docs/schemas/` (`scripts/validate_mocks.py` 8/8 OK)

## Next 3 Steps
1. C-08: Build `tests/security/` (40+ SSRF URLs, archive attacks, secret redaction, prompt injection, XSS corpus, headers, ownership) + `docs/SECURITY.md`.
2. C-09: Add `.github/workflows/ci.yml` (SHA-pinned actions, least-privilege, all jobs) + `.github/dependabot.yml`.
3. C-11 / C-14 / C-16: Add e2e tests, architecture/ADR/SLO/runbook docs, and `docs/ACCEPTANCE_REPORT.md`.

## Open Risks
- Neon `DATABASE_URL` and Clerk / Vercel credentials are not yet configured in `.env`; live deployment (C-02/C-07) will need human-supplied env vars or Vercel dashboard linking if not already linked.
- `agent/b-backend` is currently working on B-03 in `codescribe-ai-target`; we will merge B's branch at C-05 (and whenever B's ledger shows new ticks).
