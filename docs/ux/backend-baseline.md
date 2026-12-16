# Phase 0 Backend Baseline & Contract Audit

- **Target Repo**: `C:\Users\avadu\CodeScribe-AI` (`https://github.com/Sidd2721/CodeScribe-AI.git`)
- **Commit**: `3c28f52cc94eb012ed9690437d9a829793f26ae6` (`main`, clean except untracked `docs/ux/` and `tests/golden/`)
- **Node.js**: `v26.5.1` (`npx skills@latest --help` verified working, exit 0)
- **Python**: `3.10.11` (from `C:\Users\avadu\OneDrive\Desktop\codescribe-ai-target\.venv\Scripts\python.exe`), `3.14.2` system default
- **OpenAPI Spec SHA-256** (`docs/openapi.yaml`): `4022914151AB71C591324B48CA016284DD31365697B4D1EB71C1ECE0C4280489`

---

## 1. Git & Deployment Config Check (VERIFIED)

### Git State
- `git rev-parse HEAD`: `3c28f52cc94eb012ed9690437d9a829793f26ae6`
- `git status`: On branch `main`, up to date with `origin/main`, untracked `docs/ux/` (plus `tests/golden/` created by this audit)
- `git remote -v`: `origin https://github.com/Sidd2721/CodeScribe-AI.git` (fetch/push)
- `git log -n 5 --oneline`:
  - `3c28f52 Merge branch 'agent/b-backend'`
  - `0dc43ae fix(api,security,llm): harden request validation, wire security headers, fix rate-limit Retry-After, redact bare tokens, and persist AI provenance`
  - `745089a fix(frontend): use highlight.js browser CDN bundle, relax Clerk probe CSP, and finalize release docs`
  - `a832050 b: clarify health port blocker (B-01, AC-90)`
  - `8f8d678 b: refresh Linux mutation evidence (B-21, AC-71)`

### `vercel.json`, CSP, and Cache Headers
- `vercel.json` defines `regions: ["iad1"]`, rewrites `/api/(.*)` -> service `codescribe-ai` (`api/index.py`) and `/(.*)` -> service `frontend` (`public/`). No static `headers` block is configured in `vercel.json`.
- **CSP & Security Headers** ([app/security/headers.py](file:///C:/Users/avadu/CodeScribe-AI/app/security/headers.py) and [app/__init__.py](file:///C:/Users/avadu/CodeScribe-AI/app/__init__.py#L38-L46)):
  - On `/api/*` responses: `Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  - On non-API responses: same security headers except no `Content-Security-Policy` header from Flask.
- **Cache Headers** ([app/routes.py](file:///C:/Users/avadu/CodeScribe-AI/app/routes.py#L58-L59)):
  - `GET /api/me`: `Cache-Control: no-store`
  - `GET /api/jobs/<id>*` (job, tree, graph, symbol, diagram, insights, overview, export): `Cache-Control: private, no-cache` + strong `ETag`

---

## 2. Baseline Quality Gates (VERIFIED)

All gates executed in `C:\Users\avadu\CodeScribe-AI` using `C:\Users\avadu\OneDrive\Desktop\codescribe-ai-target\.venv\Scripts\python.exe` (Python 3.10.11):

| Gate | Command | Result | Raw Count / Notes |
| --- | --- | --- | --- |
| Unit tests | `pytest tests/unit -q` | PASS | **68 passed** in 4.42s |
| Contract tests | `pytest tests/contract -q` | PASS | **3 passed** in 2.12s |
| Property tests | `pytest tests/property -q` | PASS | **6 passed** in 2.95s |
| Security tests (excl. `test_auth.py`) | `pytest tests/security --ignore=tests/security/test_auth.py -q` | PASS | **97 passed** in 2.78s |
| `tests/security/test_auth.py` | `pytest tests/security/test_auth.py -q` | ERROR (env) | Collection error on Python 3.10.11: `ImportError: cannot import name 'UTC' from 'datetime'` (requires Python 3.11+) |
| Eval tests | `pytest tests/eval -q` | PASS | **1 passed** in 2.14s |
| Integration tests | `pytest tests/integration -q` | PASS | **19 passed, 1 skipped** in 2.61s (`test_postgres_store.py` skipped: `TEST_DATABASE_URL` not set; in-memory store used) |
| Playwright E2E | `pytest tests/e2e -q` | PASS | **5 passed** in 33.62s |
| Ruff lint | `ruff check app tests scripts` | PASS | Exit 0 (`All checks passed!`) |
| Mypy typecheck | `mypy app --ignore-missing-imports` | PASS | Exit 0 (`Success: no issues found in 45 source files`) |
| Import boundaries | `python -m importlinter.cli` | PASS | Exit 0 (all 3 contracts in `.importlinter` pass) |
| Spectral OpenAPI lint | `spectral lint docs/openapi.yaml` | PASS | Exit 0 (`No results with a severity of 'error' found!`) |
| Schemathesis fuzz | `python -m schemathesis.cli run docs/openapi.yaml --experimental=openapi-3.1 --base-url http://127.0.0.1:5055/api --checks not_a_server_error --hypothesis-max-examples=5` | PASS | **17/17 operations passed** (73/73 `not_a_server_error` checks) in 5.01s. Note: `Makefile` uses `--url`, which is invalid in Schemathesis 3.38.5 (`--base-url` + `--experimental=openapi-3.1` required). |
| Secret scan (`verify_all.sh`) | Python regex scan over `git ls-files` (excl. `tests/`, `.env.example`) | PASS | **0 hits** |
| Secret scan (`gitleaks`) | `gitleaks detect --source . --no-git` | INFO | 6 findings in placeholder/test/doc lines (`.env.example`:11,16, `app/llm/router.py`:96, `docs/STRUCTURE.md`:114, `tests/security/test_auth.py`:61,196) |

---

## 3. Live Local Endpoint Audit & Golden Snapshots (VERIFIED)

Local Flask server (`flask --app api.index run --host 127.0.0.1 --port 5055`) was queried against `public/js/views/analyze.js` `SAMPLE_PYTHON` in `quick` mode (`job_id: c3463781-6ff7-4220-b97f-1ceaeb71c361`). Golden bodies and response headers are saved in `tests/golden/`.

### Endpoint Status, Size & Key Headers
- `GET /api/health` -> `200`, `154 B`, `Content-Type: application/json`, `X-Request-Id`, `CSP`, `nosniff`, `DENY`
- `GET /api/status` -> `200`, `157 B`, `Content-Type: application/json`, `X-Request-Id`, `CSP`
- `GET /api/config` -> `200`, `495 B`, `Content-Type: application/json`, `X-Request-Id`, `CSP`
- `GET /api/me` -> `200`, `89 B`, `Cache-Control: no-store`, `X-Request-Id`, `CSP`
- `GET /api/identity` -> `404` (`application/problem+json`) — endpoint is `/api/me`, not `/api/identity`
- `POST /api/analyze` (`quick`, `SAMPLE_PYTHON`) -> `200`, `222 B`, `Content-Type: application/json`
- `GET /api/jobs/<id>` -> `200`, `222 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/tree` -> `200`, `536 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/graph` -> `200`, `1392 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/symbols/pasted.py%3A%3Acompute_wait_seconds` -> `200`, `2223 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/diagram?type=architecture` -> `200`, `268 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/diagram?type=callflow` -> `200`, `264 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/diagram?type=class` -> `200`, `267 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/insights` -> `200`, `577 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/overview` -> `200`, `338 B`, `Cache-Control: private, no-cache`, `ETag`
- `GET /api/jobs/<id>/export?format=json` -> `200`, `9323 B`, `Content-Type: application/json`, `Content-Disposition: attachment; filename=<id>.json`, `ETag`
- `GET /api/jobs/<id>/export?format=md` -> `200`, `3140 B`, `Content-Type: application/zip`, `Content-Disposition: attachment; filename=<id>-docs.zip`, `ETag`
- `GET /api/jobs/<id>/export?format=html` -> `200`, `3427 B`, `Content-Type: application/zip`, `Content-Disposition: attachment; filename=<id>-html.zip`, `ETag`
- **Headers absent on 200 responses**: `Vary` and `X-RateLimit-*` / `Retry-After` (`Retry-After` is only emitted on 429/503).

### Real Responses vs `public/mock/` Diff
- **Exact top-level key match**: `config`, `status`, `me`, `tree`, `diagram_architecture`, `diagram_callflow`, `diagram_class`, `insights`, `overview`.
- **Drift in `analyze` vs `public/mock/job_done.json`**:
  - Only in real: `stats`
  - Only in mock: `cache_hits`, `created_at`, `degraded_count`, `expires_at`, `owner`, `providers`, `source`
- **Drift in `graph` vs `public/mock/graph.json`**:
  - Top-level keys only in real: `dead_code_candidates`, `docstring_coverage`, `levels`, `pagerank`
  - `nodes[]` keys in real: `["id", "level", "rank"]`
  - `nodes[]` keys in mock: `["id", "kind", "level", "name", "rank"]` (**`kind` and `name` are NOT returned by real `/graph`**)
  - `edges[]` keys match: `["confidence", "source", "target", "type"]`

---

## 4. Resolution of All UNVERIFIED Items (VERIFIED)

1. **Diagram depth range**:
   - `docs/openapi.yaml` specifies `minimum: 0` with no `maximum`. `app/routes.py:421` parses `int(request.args.get("depth", 3))` with no upper/lower bound check, and `app/render/mermaid.py` clamps with `max(0, depth)`.
   - Live test on `depth=-1, 0, 1, 3, 5, 6, 10`: **all returned `200 OK`**. Neither `1-5` nor `1-6` is enforced by the backend.
2. **Tree/graph readability before job finishes**:
   - Started a `standard`-mode job (`status: "planned"`, `progress: 0/12`, `done: false`) with `X-Dev-User: dev-user`.
   - Before any `/advance` call, `GET /api/jobs/<id>/tree` returned `200 OK` (all 12 symbols present with `doc_status: "ready"`) and `GET /api/jobs/<id>/graph` returned `200 OK` (13 nodes). **Both are immediately readable before job completion.**
3. **Real `graph` fields vs `public/mock/graph.json`**:
   - Real `graph` exposes `cycles`, `dead_code_candidates`, `docstring_coverage`, `edges`, `levels`, `nodes`, `pagerank`.
   - Real `graph.nodes[]` exposes only `id`, `level`, `rank` (missing `kind` and `name` from `public/mock/graph.json`).
4. **K1 Test (Client-driven vs Server-driven jobs)**:
   - Started `standard`-mode job (`job_id: 70eaeba2-227e-48b5-aa04-941a5c6ca69d`, `12` symbols, `next_poll_ms: 500`, `status: "planned"`).
   - Stopped calling `POST /advance` and waited `3.0s` (6 poll intervals).
   - `GET /api/jobs/<id>` after 3.0s: still `status: "planned"`, `progress: {"done": 0, "total": 12}`, `done: false`.
   - Called `POST /api/jobs/<id>/advance` once -> `status: "done"`, `progress: {"done": 12, "total": 12}`, `done: true`.
   - **Confirmed: jobs are 100% client-driven** (require explicit `POST /api/jobs/<id>/advance` calls).
5. **Layering (`level` semantics)**:
   - Tested `entry() -> middle() -> leaf()`: `entry` = `level 2`, `middle` = `level 1`, `leaf` = `level 0` (`module` = `level 0`).
   - **Callers sit ABOVE callees** (higher `level` = caller, `level 0` = leaf/callee). Non-cyclic `calls` edges go strictly downward (`source_level > target_level`).
   - Tested cycle `alpha() <-> beta()` called by `gamma()`: `gamma` = `level 1`, `alpha` = `level 0`, `beta` = `level 0`. Cycle edges (`alpha -> beta`, `beta -> alpha`) have `source_level == target_level` (`0 -> 0`), violating strict downward layering.
6. **Synthetic 600-node repo payload sizes vs 3.0 MB / 4.5 MB limits**:
   - Analyzed a 600-function chained Python file (`14,776 B` input, `601` symbols) in `quick` mode:
     - `export?format=json`: **1,090,919 B (1.04 MB) raw** | **88,935 B (86.8 KB) gzip** (largest response)
     - `graph`: **133,251 B raw** | **12,044 B gzip**
     - `export?format=html`: **119,246 B raw** | **74,081 B gzip**
     - `export?format=md`: **117,595 B raw** | **73,245 B gzip**
     - `tree`: **80,873 B raw** | **5,052 B gzip**
     - `diagram?type=architecture`: **42,070 B raw** | **8,750 B gzip**
     - `insights`: **32,520 B raw** | **1,735 B gzip**
     - `overview`: **10,972 B raw** | **1,580 B gzip**
   - All responses are well under the 3.0 MB warning line and 4.5 MB Vercel limit. (Note: anonymous paste input > `50,000 B` returns `413 INPUT_TOO_LARGE`.)
7. **OpenAPI document hash**:
   - `docs/openapi.yaml` SHA-256: `4022914151AB71C591324B48CA016284DD31365697B4D1EB71C1ECE0C4280489`.

---

## 5. Remaining UNVERIFIED Items

- `TEST_DATABASE_URL` Postgres integration (`tests/integration/test_postgres_store.py` was skipped because `TEST_DATABASE_URL` is unset).
- `tests/security/test_auth.py` under Python 3.11+ with project dependencies installed (failed collection under Python 3.10.11 due to `datetime.UTC`).
