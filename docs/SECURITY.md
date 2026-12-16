# Security Architecture & Verification (`docs/SECURITY.md`)

## 1. Threat Model & Trust Boundaries

CodeScribe AI processes untrusted Python source code (pasted text, uploaded `.zip` archives, and public GitHub repositories) and sends constrained AST-derived metadata plus delimited source excerpts to external LLM providers.

| Trust Boundary | Untrusted Input | Security Controls | Owner |
|---|---|---|---|
| **TB-1: Client -> API** | HTTP requests, `Authorization` Bearer JWTs, `X-Request-ID`, `Idempotency-Key`, `X-Forwarded-For` | Clerk JWT verification (`clerk_backend_api` + JWKS fallback, `azp` check), `ENV=production` fail-closed against `AUTH_MODE=dev`, salted SHA-256 `client_fingerprint` ignoring spoofable forwarded headers (`app/security/fingerprints.py`), RFC 9457 `problem+json` error hygiene (`app/security/hygiene.py`). | Agent C (`app/auth/`), Agent B (`app/security/`) |
| **TB-2: GitHub URL Importer -> Network** | User-supplied repository URLs and HTTP redirect targets | Strict `https://github.com/{owner}/{repo}` parsing (`app/security/github.py`), rejection of IPv4/IPv6 literals, octal/hex/decimal IPs, userinfo (`@`), explicit ports, non-HTTPS schemes, and redirect hop validation against `github.com`, `codeload.github.com`, and `objects.githubusercontent.com`. | Agent B (`app/security/github.py`) |
| **TB-3: ZIP Upload -> In-Memory Parser** | Multipart `.zip` archives | In-memory inspection via `zipfile.ZipFile` (`app/security/zipfiles.py`), no disk extraction, rejection of path traversal (`..`), absolute paths (`/etc/passwd`), null bytes, symlinks (`S_IFLNK`), special files (`S_IFIFO`), duplicate paths, and resource caps (`MAX_FILES=400`, `MAX_FILE_BYTES=300000`, `MAX_DECOMPRESSED_BYTES=30000000`, `MAX_COMPRESSION_RATIO=100`). | Agent B (`app/security/zipfiles.py`) |
| **TB-4: Source Code -> AST Analysis** | Arbitrary Python source files | Pure `ast.parse` only. Static AST scan bans `exec`, `eval`, `__import__`, `importlib`, `subprocess`, `os.system`, `os.popen`, `pickle`, `marshal`, unsafe `yaml.load`, and `inspect` across `app/`. | Agent B (`app/analysis/`), Agent C (`tests/security/test_static_and_headers.py`) |
| **TB-5: Source Code -> Storage & LLM** | Credentials in user code, prompt-injection payloads | Pre-storage & pre-LLM redaction (`app/security/redaction.py`) returning metadata-only findings (`kind`, `path`, `offset`); per-call random XML-style delimiter `wrap_untrusted_code()` (`app/security/wrappers.py`). | Agent B (`app/security/redaction.py`, `wrappers.py`) |
| **TB-6: API / Static UI -> Browser** | Rendered Markdown, Mermaid diagrams, HTTP responses | Security headers (`Content-Security-Policy` with `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`), DOMPurify sanitization, strict Mermaid mode, and HTML escaping. | Agent B (`app/security/headers.py`), Agent C (`public/`) |

---

## 2. Verification Matrix (Observed Test Results)

Commands executed in `C:\Users\avadu\OneDrive\Desktop\wt-c`:
- `.venv\Scripts\python.exe -m pytest tests/security -q --ignore=tests/security/test_auth.py` -> **91 passed, 2 xfailed** (2.50s)
- `py -3 -m pytest tests/security -q` -> **100 passed, 2 xfailed** (2.17s)

| AC | Attack / Control | Test File | Expected | Actual |
|---|---|---|---|---|
| **AC-40** | Static AST scan of `app/` for `exec`, `eval`, `__import__`, `importlib`, `subprocess`, `os.system`, `pickle`, `marshal`, unsafe `yaml.load`, `inspect` | `tests/security/test_static_and_headers.py::test_static_ast_scan_bans_dangerous_primitives_in_app` | Zero violations across all `.py` files in `app/` | **PASS** (0 violations) |
| **AC-40** | Malicious fixture (`open(...)`, `os.system`, `eval`, `raise`) parsed, redacted, wrapped | `tests/security/test_static_and_headers.py::test_malicious_fixture_causes_no_side_effects` | AST parse succeeds; marker file not created; no exception | **PASS** |
| **AC-41** | 54 hostile SSRF URLs (IPv4/IPv6 loopback, `169.254.169.254`, private CIDRs, octal/hex/decimal IPs, `@` userinfo, non-443 ports, `http://`, `file://`, `gopher://`, non-GitHub hosts, traversal/query) + 10 hostile redirect hops | `tests/security/test_ssrf_corpus.py` | All 54 URLs and 10 redirect hops raise `GitHubURLRejected`; valid `github.com` URLs and download redirects pass | **PASS** (66/66 tests passed) |
| **AC-41** | Malicious ZIPs: zip slip (`../`, `..\\`), absolute (`/etc/passwd`, `\\Windows\\...`), null byte, symlink (`S_IFLNK`), FIFO (`S_IFIFO`), zip bomb (>100:1), count flood (401 files), per-file (>300 KB), total decompressed (>30 MB) | `tests/security/test_archive_attacks.py` | All malicious archives raise `ZipRejected`; valid ZIP extracts | **PASS** (14 passed, 1 `xfail`: Windows drive `C:\evil.py` not rejected by `app/security/zipfiles.py`; logged in `docs/HANDOFF_C_TO_B.md`) |
| **AC-42** | Secret redaction (Gemini `AIza...`, Groq `gsk_...`, GitHub `ghp_...`, Postgres URL, PEM private key, high-entropy `api_key`) | `tests/security/test_redaction_and_prompt.py` | Secret replaced with `<REDACTED>`; findings contain only `kind`, `path`, `offset` | **PASS** (6 parameterized cases passed; 1 `xfail` for bare `ghp_...` token without assignment; logged in `docs/HANDOFF_C_TO_B.md`) |
| **AC-42** | Prompt-injection containment & random per-request delimiter | `tests/security/test_redaction_and_prompt.py` | Distinct `CODESCRIBE_UNTRUSTED_<hex>` delimiters per call; spoofed closing tags contained inside outer delimiter | **PASS** (2/2 passed) |
| **AC-44** | Security headers (`Content-Security-Policy`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`) | `tests/security/test_static_and_headers.py::test_security_headers_applied_correctly` | All required headers present on response after `apply_security_headers()` | **PASS** |
| **AC-20..25** | Clerk JWT auth, `azp` validation, tampered/expired JWT rejection, `ENV=production` fail-closed | `tests/security/test_auth.py` | Unauthorized requests return 401 `problem+json`; `ENV=production` + `AUTH_MODE=dev` refuses startup | **PASS** (9/9 passed under `py -3 -m pytest`) |
