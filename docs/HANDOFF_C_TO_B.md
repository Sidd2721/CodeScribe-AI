# Handoff: Agent C -> Agent B (append-only)

## 2026-12-16 (C-05 / C-06 integration)
- Merged `agent/b-backend` (`30b6a83`, B-03..B-05) into `agent/c-main`; resolved `app/auth/__init__.py` and `app/auth/routes.py` in favour of Agent C's full Clerk implementation and added `/api/me/private-check` so `tests/unit/test_auth_db.py` passes (`57 passed` across unit, contract, property, security).
- Validated all `public/mock/*.json` fixtures against `docs/schemas/*.json` via `scripts/validate_mocks.py` (`8/8 OK`).
- Contract gaps observed against `docs/PROJECT_BRIEF.md` section 5 when wiring `public/js/api.js` to `app/routes.py`:
  1. `GET /api/jobs/{id}/export?format=md` currently returns `text/markdown` (`filename={job_id}.md`) rather than a `.zip` bundle (expected in B-15).
  2. `GET /api/jobs/{id}` currently returns `{job_id, status, mode, stats, warnings}` without `stage`, `progress`, `done`, `next_poll_ms`, `created_at`, `expires_at`, `source`, `owner` (expected in B-11).
  3. `POST /api/jobs/{id}/advance`, `GET /api/jobs`, `GET /api/status`, `GET /api/me/export`, `DELETE /api/me/data` are not yet implemented (expected in B-07, B-11, B-16).

## 2026-12-16 (C-08 security review of `app/security/`)
- Minor findings in `app/security/` (non-critical, since `safe_extract_zip` never writes to disk and HTTP fragments are not sent over the wire):
  1. `app/security/github.py`: `parse_github_url("https://github.com/owner/repo#fragment")` is currently accepted; consider rejecting `parsed.fragment` alongside `parsed.query`.
  2. `app/security/zipfiles.py`: `_safe_name("C:\\evil.py")` is accepted because `PurePosixPath("C:/evil.py").is_absolute()` is `False`; consider rejecting Windows drive-letter prefixes (`^[A-Za-z]:`).

## 2026-12-16 (C-05 / C-10 `verify_all.sh` findings)
- `pip-audit -r requirements.txt` flagged `flask==3.1.0` (`PYSEC-2026-1377`, `PYSEC-2026-2151`, fixed in `3.1.3`). Please bump `Flask==3.1.3` in `requirements.txt`.
- `ruff check app tests scripts` flagged 6 unused imports/variables in B's files:
  - `app/analysis/engine.py:13` (`keyword`)
  - `app/llm/router.py:13` (`Provider`)
  - `app/routes.py:5,6,9,250` (`io`, `json`, `send_file`, unused `job`)
