# Agent C Checkpoint

## Current Status
- Active branch: `agent/c-main`
- Worktree: `C:\Users\avadu\OneDrive\Desktop\codescribe-ai-c`
- Completed: C-01, C-03, C-04 (including `scripts/validate_mocks.py` 8/8 against `docs/schemas/`), C-05 (`verify_all.sh`, `smoke.sh`, `smoke_local.py`).
- Partial: C-02 (awaiting Vercel live preview URL + `DATABASE_URL`), C-06 (quick-mode real API verified via `smoke_local.py`; B-07/B-11/B-15/B-16 endpoints logged in `docs/HANDOFF_C_TO_B.md`).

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
