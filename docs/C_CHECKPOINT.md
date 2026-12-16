# Agent C Checkpoint

## Completed / In-Progress Foundations
- **C-01 Repo restructure**:
  - Moved legacy `frontend/ templates/index.html`, `static/script.js`, `static/style.css` to `public/legacy/` and removed empty legacy dirs.
  - Created directory structure, updated `.gitignore`, `.env.example`, `Makefile`, `AGENTS.md`, `.pre-commit-config.yaml`, `.importlinter`, `ruff.toml`, `docs/THIRD_PARTY.md`, `docs/DECISIONS_LOG.md`, and Python 3.11 `.venv`.
- **C-02 Vercel walking-skeleton config**:
  - Created `api/index.py`, `vercel.json`, `render.yaml`, and `docs/DEPLOYMENT.md` (not yet deployed to live Vercel).
- **C-03 Clerk auth end to end**:
  - Implemented `app/auth/__init__.py` (`UserCtx`, `current_user`, `require_auth`, fail-closed production check, networkless `CLERK_JWT_KEY` verification + dev mode) and `app/auth/routes.py` (`GET /api/config`, `GET /api/me`).
  - Added `tests/security/test_auth.py` (9 passed; mypy & ruff clean in `app/auth/`).
- **C-04 / C-06 Frontend (mock mode & real API alignment)**:
  - Implemented `public/index.html`, `public/css/app.css`, `public/js/*` (state, router, api, auth, views, components), `public/LIBS.md`, `public/TESTIDS.md`, and 16 mock fixtures in `public/mock/`.
  - Aligned `public/js/components/docPanel.js` with `app/render/offline.py` shapes; all 16 mock files validated against `docs/schemas/*.json`.
- **C-05 Integration & Verification scripts**:
  - Created `scripts/validate_mocks.py`, `scripts/verify_all.sh`, and `scripts/smoke.sh`.
- **C-08 Security tests & docs**:
  - Added `tests/security/` suite (`test_auth.py`, `test_ssrf_corpus.py`, `test_archive_attacks.py`, `test_redaction_and_prompt.py`, `test_static_and_headers.py`) and `docs/SECURITY.md`.
- **C-09 CI**:
  - Created `.github/workflows/ci.yml` (actions pinned by SHA, least-privilege permissions).
- **C-11 E2E smoke test**:
  - Created `tests/e2e/test_smoke_ui.py` (static shell & mock fixture test passes; Playwright browser tests skip when `playwright` is not installed).
- **C-14 Documentation foundations**:
  - Created `docs/ARCHITECTURE.md`, `docs/RUNBOOK.md`, `docs/SLO.md`, `docs/STRUCTURE.md`, and 9 ADRs in `docs/adr/001..009`.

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
1. Merge Agent B's latest commits (`B-06..B-08`: `app/db/`, `app/quota.py`, `app/routes.py`, `docs/openapi.yaml`) and re-run `bash scripts/verify_all.sh` and `scripts/smoke.sh`.
2. Resolve remaining lint/typecheck/pip-audit items (`Flask==3.1.0` -> `3.1.3` or `3.1.1+` per `pip-audit`, B-side ruff/mypy items in `docs/HANDOFF_C_TO_B.md`).
3. Deploy v0.1 to Vercel + Neon and run `scripts/smoke.sh https://<live-url>` (C-07).

## Open Risks
- `pip-audit` flagged `Flask==3.1.0` (fix versions `3.1.1`/`3.1.3`) and `setuptools==65.5.0`.
- `playwright` is not installed in `.venv`, so Playwright browser E2E tests are currently skipped locally.
- Live Vercel + Neon deployment and `TEST_DATABASE_URL` integration tests have not yet been executed against a live Postgres instance.
