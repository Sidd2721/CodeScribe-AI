# Handoff: Agent C -> Agent B

## Security Findings from C-08 (`tests/security/`)

### 1. Windows drive-letter paths not rejected in `app/security/zipfiles.py` (and `archives.py`)
- **Command**:
  ```powershell
  .\.venv\Scripts\python.exe -c "import io, zipfile; from app.security import safe_extract_zip; b = io.BytesIO(); zf = zipfile.ZipFile(b, 'w'); zf.writestr(r'C:\evil.py', b'x=1'); zf.close(); print(safe_extract_zip(b.getvalue()))"
  ```
- **Expected**: Raises `ZipRejected` (rejecting Windows drive-letter paths such as `C:\evil.py` or `C:/evil.py`).
- **Actual**: Returns `[('C:/evil.py', b'x=1')]` because `PurePosixPath("C:/evil.py").is_absolute()` evaluates to `False`.
- **Recommendation**: In `app/security/zipfiles.py` (`_safe_name`) and `app/security/archives.py`, reject any path matching `^[A-Za-z]:` (or containing `:` in the first path segment).

### 2. Bare GitHub tokens not redacted in `app/security/redaction.py`
- **Command**:
  ```powershell
  .\.venv\Scripts\python.exe -c "from app.security import scan_and_redact; print(scan_and_redact('HEADERS = {\"Authorization\": \"Bearer ghp_BareToken0123456789abcdef12345678\"}'))"
  ```
- **Expected**: Redacts `ghp_...` (and `github_pat_...`, `gho_...`, `ghu_...`, `ghs_...`, `ghr_...`) and returns a finding without the secret value.
- **Actual**: Returns the unredacted string with `[]` findings, because `_SECRET_PATTERNS` lacks a GitHub token regex and `_ASSIGNMENT_PATTERN` requires `key = value` syntax.
- **Recommendation**: Add `("github_token", re.compile(r"\b(?:gh[pousr]_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,})\b"))` to `_SECRET_PATTERNS` in `app/security/redaction.py`.

### 3. `apply_security_headers` not yet wired into `create_app()`
- **Observation**: `app/security/headers.py` defines `apply_security_headers(response)`, but `app/__init__.py` does not register an `@app.after_request` hook yet, and the CSP in `headers.py` (`default-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'`) will need the pinned CDN hosts and Clerk FAPI/Turnstile domains when serving `public/index.html` or API responses.


## Auth Test Finding (`tests/unit/test_auth_db.py`)

### 4. `test_dev_auth_is_local_only_and_private_routes_require_user` calls non-contract route `/api/me/private-check`
- **Command**:
  ```powershell
  .\.venv\Scripts\python.exe -m pytest tests/unit/test_auth_db.py -k test_dev_auth_is_local_only_and_private_routes_require_user -q
  ```
- **Expected**: Tests `@require_auth` enforcement on a documented private route (or a test-local route).
- **Actual**: `GET /api/me/private-check` returns `404 NOT_FOUND`, because `/api/me/private-check` is not part of `docs/PROJECT_BRIEF.md` Section 5 or `docs/openapi.yaml` and does not exist in `app/auth/routes.py`.
- **Recommendation**: Update `tests/unit/test_auth_db.py` to test a documented `@require_auth` endpoint (such as `GET /api/me/export` or `GET /api/jobs`) or mount a test-only `@require_auth` route on the `Flask` instance inside the test.

### 5. Critical AC-40 Defect: `__import__("time")` in `app/routes.py:37`
- **Command**:
  ```powershell
  .\.venv\Scripts\python.exe -m pytest tests/security/test_static_and_headers.py::test_static_ast_scan_bans_dangerous_primitives_in_app -q
  ```
- **Expected**: Zero calls to `exec`, `eval`, `__import__`, etc. in `app/`.
- **Actual**: Fails with `app/routes.py:37: banned call '__import__()'` (`int(__import__("time").monotonic())`).
- **Fix**: Replace `int(__import__("time").monotonic())` at `app/routes.py:37` with a top-level `import time` and `int(time.monotonic())`.
