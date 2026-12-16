# CodeScribe AI — System Architecture

CodeScribe AI turns a Python repository into accurate, navigable, visual technical documentation. Its core architectural invariant is **fact-grounded generation**: a deterministic AST + graph layer extracts verifiable program facts first, an LLM layer explains only those facts under strict JSON schemas, and a deterministic verifier scores every explanation before it reaches the user—falling back to an offline deterministic tier whenever AI is disabled, rate-limited, or ungrounded.

---

## 1. C4 Level 1: System Context

```mermaid
flowchart TB
    anon["Anonymous User<br/>(Browser: Quick Paste Only)"]
    user["Signed-in User<br/>(Browser: AI Mode, GitHub, Zip, History)"]

    subgraph cs["CodeScribe AI"]
        system["CodeScribe AI Platform<br/>(Vercel Static + Flask Serverless + Neon Postgres)"]
    end

    clerk["Clerk<br/>(Identity Provider & Session JWTs)"]
    github["GitHub<br/>(Public Repo Zipball Downloads via HTTPS)"]
    llm["LLM Providers<br/>(Gemini, Groq, Cerebras, OpenRouter)"]

    anon -->|"Pastes Python snippet, views docs & diagrams"| system
    user -->|"Signs in, uploads repo/zip, exports docs"| system
    user -->|"Authenticates via Clerk JS SDK"| clerk
    system -->|"Verifies JWT offline using CLERK_JWT_KEY"| clerk
    system -->|"Fetches public repo zipball (SSRF-guarded)"| github
    system -->|"Sends redacted AST facts & delimited excerpts"| llm
```

---

## 2. C4 Level 2: Container Diagram

```mermaid
flowchart TB
    browser["Web Browser<br/>(Vanilla HTML/CSS/ES Modules in public/)"]

    subgraph vercel["Vercel Edge & Serverless (iad1)"]
        cdn["Vercel Static CDN<br/>(public/index.html, js/, css/, mock/)"]
        flask["Flask Serverless Function<br/>(api/index.py -> app:create_app, maxDuration=60s)"]
    end

    subgraph data["Neon Serverless Postgres"]
        db[("Neon Postgres<br/>(Pooled via -pooler, sslmode=require)")]
    end

    clerk_ext["Clerk Auth<br/>(Session JWTs)"]
    gh_ext["GitHub API/Archive<br/>(HTTPS Zipball)"]
    llm_ext["LLM Providers<br/>(Gemini / Groq / Cerebras / OpenRouter)"]

    browser -->|"GET / (static assets)"| cdn
    browser -->|"HTTPS /api/* + Bearer JWT + X-Request-ID"| flask
    browser -.->|"Clerk.session.getToken()"| clerk_ext
    flask -->|"psycopg3 pooled SQL (jobs, symbols, doc_cache, rate_limits)"| db
    flask -->|"HTTPS zipball fetch (redirect-validated)"| gh_ext
    flask -->|"httpx JSON requests (redacted, delimited)"| llm_ext
```

> **Fallback Host:** `render.yaml` defines an identical Python web service running `api.index:app` against the same Neon Postgres database and environment variables if Vercel is unavailable.

---

## 3. C4 Level 3: Backend Component Diagram

```mermaid
flowchart TB
    subgraph web["HTTP & Auth Layer (Flask)"]
        routes["app.routes (api_bp)<br/>/api/analyze, /api/jobs/*, /api/health, /api/status"]
        auth_routes["app.auth.routes (auth_bp)<br/>/api/config, /api/me"]
        auth_core["app.auth<br/>current_user(), require_auth, CLERK_JWT_KEY"]
        errors["app.errors<br/>RFC 9457 application/problem+json"]
        idemp["app.idempotency [planned]<br/>Idempotency-Key + ETag"]
        ratelimit["app.ratelimit & app.quota [planned]<br/>Postgres token bucket & daily quotas"]
    end

    subgraph security["Security Boundary (app.security)"]
        sec_redact["redaction.py<br/>Pattern + entropy secret redaction"]
        sec_url["urls.py / github.py<br/>SSRF-safe GitHub URL & redirect check"]
        sec_zip["archives.py / zipfiles.py<br/>Zip-slip, symlink, bomb guards"]
        sec_wrap["wrappers.py & headers.py<br/>Prompt delimiter & CSP/security headers"]
    end

    subgraph core["Pure Analysis & Rendering (No Flask / DB / HTTP)"]
        ingest["app.ingest [planned]<br/>Paste, Zip, GitHub zipball"]
        analysis["app.analysis [planned]<br/>ast.parse extractor + networkx graph"]
        render["app.render [planned]<br/>Offline docs, Mermaid, MD/JSON/HTML export"]
    end

    subgraph pipeline_llm["Pipeline & AI Layer"]
        pipeline["app.pipeline [planned]<br/>Lease-based SKIP LOCKED advance & cache"]
        llm["app.llm [planned]<br/>Router, circuit breakers, verifier, fake LLM"]
    end

    db[("app.db [planned]<br/>psycopg3 Neon Pool & Migrations")]

    routes --> auth_core
    routes --> idemp
    routes --> ratelimit
    routes --> ingest
    routes --> pipeline
    routes --> render
    auth_routes --> auth_core

    ingest --> sec_redact
    ingest --> sec_url
    ingest --> sec_zip
    ingest --> analysis

    pipeline --> analysis
    pipeline --> llm
    pipeline --> render
    pipeline --> db

    llm --> sec_wrap
    llm --> sec_redact

    ratelimit --> db
    idemp --> db
    auth_routes -.-> ratelimit
```

---

## 4. Module Boundaries (Enforced by `import-linter`)

Architecture boundaries are statically enforced in CI and locally via `lint-imports` (`.importlinter`):

| Contract | Source Modules | Forbidden Imports | Rationale |
| :--- | :--- | :--- | :--- |
| `analysis-and-render-pure` | `app.analysis`, `app.render` | `flask`, `psycopg`, `httpx`, `app.db` | Keeps AST parsing, graph algorithms, offline doc synthesis, and Mermaid rendering pure, deterministic, and testable without HTTP or DB state. |
| `security-no-db` | `app.security` | `app.db` | Keeps SSRF validation, zip extraction, secret redaction, and prompt wrapping stateless and free of persistence coupling. |
| `llm-no-flask` | `app.llm` | `flask` | Decouples LLM provider adapters, routing, circuit breakers, and verification from HTTP request/response lifecycles. |

**Static Safety Invariant:** `app/` must never execute analyzed user code. A dedicated static security test bans `exec`, `eval`, `__import__`, `importlib`, `subprocess`, `os.system`, `pickle`, `marshal`, unsafe `yaml.load`, and `inspect`.

---

## 5. Core Data Flows

### 5.1 Quick Mode (`POST /api/analyze`, `mode="quick"`)
1. **Auth & Limits:** `app.auth` resolves `UserCtx` (anonymous allowed for `paste` only within `ANON_MAX_PASTE_BYTES`). `app.ratelimit` checks the Postgres token bucket using salted IP hash or `user_id`.
2. **Redaction & AST Extraction:** `app.security.redaction` strips secrets (pattern + entropy) before any storage. `app.analysis` parses Python files using `ast.parse` only, isolating broken files as `file_error` entries.
3. **Graph Condensation:** `networkx` builds the dependency graph (`calls`, `imports`, `inherits`, `instantiates`), condenses strongly connected components (cycles), computes dependency-first topological levels, and ranks symbols via PageRank.
4. **Offline Synthesis:** `app.render` generates deterministic documentation from AST facts and graph metadata, returning `200 OK` (or `202` if deferred) with `job_id`, `stats`, and redaction `warnings`.

### 5.2 Standard AI Mode (`POST /api/analyze` + `POST /api/jobs/{id}/advance`)
1. **Plan:** `POST /api/analyze` validates `Idempotency-Key`, ingests input (paste, 4 MB max zip, or GitHub zipball), runs AST + graph analysis, persists `jobs`, `symbols` (with `level`, `src_hash`, `status='pending'`), and `edges`, and returns `202 Accepted`.
2. **Time-Boxed Advance:** The client polls `POST /api/jobs/{id}/advance` (respecting `next_poll_ms`). Each call runs up to `ADVANCE_BUDGET_SECONDS` (default `40s`, safely inside Vercel's `60s` `maxDuration`).
3. **Lease Claiming:** Workers claim pending or expired-lease symbols for the lowest incomplete dependency level using `UPDATE ... WHERE id IN (... FOR UPDATE SKIP LOCKED LIMIT n) RETURNING ...`. If total leased symbols across all jobs exceed `OVERLOAD_MAX_LEASED`, the API sheds load with `503 OVERLOADED` and `Retry-After`.
4. **Content-Addressed Cache:** For each symbol, `cache_key = sha256(src_hash + sorted dependency doc hashes + PROMPT_VERSION)`. Cache hits (`doc_cache`) skip LLM calls entirely; concurrent duplicate work uses single-flight (`INSERT ... ON CONFLICT DO NOTHING`).
5. **Constrained Generation & Verification:** On cache miss, `app.llm` wraps facts and redacted source excerpts with random per-request delimiters (`wrap_untrusted_code`), routes across healthy providers within `DAILY_BUDGETS`, validates strict JSON output (one repair attempt), and scores grounding against AST facts.
6. **Graceful Degradation:** Scores `< 0.60` trigger one regeneration with issues listed; persistent failures or `MAX_ATTEMPTS` (3) park the symbol with deterministic offline docs (`done_degraded`), ensuring every job completes with usable documentation.
