# Agent C Checkpoint

## Current Status
- Active branch: `agent/c-main`
- Worktree: `C:\Users\avadu\OneDrive\Desktop\codescribe-ai-c`
- Completed: C-01 (repo restructure), C-03 (`app/auth/`, `public/js/auth.js`, `tests/security/test_auth.py` 8 passed), C-04 (frontend in `public/` + 12 `public/mock/*.json` fixtures).
- Partial: C-02 (`api/index.py`, `vercel.json`, `public/index.html`, `docs/DEPLOYMENT.md` done and verified locally; awaiting Vercel Git integration + Neon `DATABASE_URL` for live preview check).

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
- [ ] Schema validation of `public/mock/*.json` against `docs/schemas/` (deferred until B-05 is merged)

## Next 3 Steps
1. C-05: Check `agent/b-backend` for new ticks, merge B's branch into `agent/c-main`, and create `scripts/verify_all.sh` and `scripts/smoke.sh`.
2. Run mock JSON validation against `docs/schemas/` once B-05 is merged.
3. C-06 / C-08: Wire real API verification and build `tests/security/` + `docs/SECURITY.md`.

## Open Risks
- Neon `DATABASE_URL` and Clerk / Vercel credentials are not yet configured in `.env`; live deployment (C-02/C-07) will need human-supplied env vars or Vercel dashboard linking if not already linked.
- `agent/b-backend` is currently working on B-03 in `codescribe-ai-target`; we will merge B's branch at C-05 (and whenever B's ledger shows new ticks).
