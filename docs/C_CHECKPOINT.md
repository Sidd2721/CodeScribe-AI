# Agent C Checkpoint

## Completed
- **C-01 Repo restructure**:
  - Moved `frontend/ templates/index.html`, `static/script.js`, and `static/style.css` to `public/legacy/` and removed empty legacy directories (`frontend/`, `static/`).
  - Created required directories: `public/`, `api/`, `tests/security/`, `tests/e2e/`, `scripts/`, `.github/workflows/`, `loadtest/`, `docs/adr/`.
  - Updated `.gitignore` (preserving Agent B's entries and adding `!.env.example`, `*.log`, `.pytest_cache/`).
  - Created `.env.example` with all Section 9 environment variables and limits (placeholders only).
  - Created `Makefile` (all Section 10 targets), `AGENTS.md`, `.pre-commit-config.yaml`, and `.importlinter` (enforcing Section 3 module boundaries).
  - Created `docs/THIRD_PARTY.md` skeleton and `docs/DECISIONS_LOG.md` initial entries.
  - Created `.venv` with Python 3.11 and ran `tests/unit`: `29 passed in 1.36s` (with `Flask==3.1.0`, `httpx==0.28.1`, `networkx==3.4.2`, `psycopg[binary,pool]==3.2.3`, `pytest`).

## Next 3 Steps
1. Complete C-02 (Vercel walking-skeleton deploy) and C-03 (Clerk auth end to end).
2. Complete C-04 (Frontend in mock mode) with mock fixtures matching the API contract.
3. Merge Agent B's branch at checkpoint and build `scripts/verify_all.sh` and `scripts/smoke.sh` (C-05).

## Open Risks
- `requirements.txt` currently pins `httpx==0.28.1` and `clerk-backend-api==1.1.0`, which conflict (`clerk-backend-api 1.1.0` requires `httpx<0.28.0,>=0.27.0`). `clerk-backend-api` needs to be bumped (e.g. `7.2.0` per investigator check) or `httpx` aligned before `pip install -r requirements.txt` succeeds cleanly.
