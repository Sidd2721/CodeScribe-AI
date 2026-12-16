# Repository Structure & Module Responsibilities

This document describes the current directory layout of `wt-c` and the responsibilities of each module. Modules specified in [PROJECT_BRIEF.md](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/PROJECT_BRIEF.md) that are owned by Agent B and not yet merged into this worktree are marked **`[planned by Agent B]`**.

---

## Directory Tree

```text
codescribe-ai/
├── .github/
│   ├── dependabot.yml              # Weekly pip & github-actions updates with 14-day release cooldown
│   └── workflows/
│       └── ci.yml                  # SHA-pinned CI: lint, mypy, import-linter, tests, security, SBOM
├── api/
│   └── index.py                    # Vercel serverless WSGI entrypoint (imports create_app)
├── app/
│   ├── __init__.py                 # Flask create_app() factory; registers api_bp and auth_bp
│   ├── config.py                   # Validated Settings dataclass from env; production auth guard
│   ├── errors.py                   # RFC 9457 application/problem+json error handlers & AppError
│   ├── logging_setup.py            # Structured JSON logging configuration (no secrets/code)
│   ├── routes.py                   # Core /api HTTP routes (health, analyze, jobs, etc.)
│   ├── auth/
│   │   ├── __init__.py             # UserCtx, current_user(), require_auth, Clerk/dev verification
│   │   └── routes.py               # auth_bp: GET /api/config, GET /api/me
│   ├── security/
│   │   ├── __init__.py             # Security module exports
│   │   ├── archives.py             # Safe archive extraction helpers
│   │   ├── errors.py               # Security-specific error types
│   │   ├── fingerprint.py          # Salted client IP fingerprinting
│   │   ├── fingerprints.py         # Fingerprinting utilities
│   │   ├── github.py               # GitHub URL & redirect-hop SSRF validation
│   │   ├── headers.py              # CSP, frame-ancestors, nosniff, Cache-Control headers
│   │   ├── hygiene.py              # Log/error hygiene helpers (strip paths/secrets)
│   │   ├── redaction.py            # Pattern + entropy secret scanner & redactor
│   │   ├── urls.py                 # Host/scheme/IP-literal URL validation
│   │   ├── wrappers.py             # Untrusted code delimiter wrapping for LLM prompts
│   │   └── zipfiles.py             # Zip-slip, symlink, bomb & compression-ratio guards
│   ├── analysis/                   # [planned by Agent B] ast.parse extractor & networkx graph engine
│   ├── db/                         # [planned by Agent B] psycopg3 Neon pool, migrations, repositories
│   ├── idempotency.py              # [planned by Agent B] Idempotency-Key & ETag helpers
│   ├── ingest/                     # [planned by Agent B] Paste, zip upload, GitHub zipball ingest
│   ├── llm/                        # [planned by Agent B] Provider adapters, router, verifier, fake LLM
│   ├── pipeline/                   # [planned by Agent B] Lease-based SKIP LOCKED advance & doc_cache
│   ├── quota.py                    # [planned by Agent B] Per-user daily AI quota checks
│   ├── ratelimit.py                # [planned by Agent B] Postgres atomic token-bucket rate limiter
│   └── render/                     # [planned by Agent B] Offline docs, Mermaid diagrams, MD/JSON/HTML export
├── bench/                          # [planned by Agent B] Raw-LLM vs pipeline benchmark scripts & repos
├── docs/
│   ├── adr/                        # Architecture Decision Records (001–009)
│   ├── schemas/                    # [planned by Agent B] JSON Schemas for API contract tests
│   ├── ARCHITECTURE.md             # C4 Mermaid diagrams, module boundaries, data flows
│   ├── C_CHECKPOINT.md             # Agent C progress checkpoint and open risks
│   ├── DECISIONS_LOG.md            # Append-only log of implementation decisions
│   ├── DEPLOYMENT.md               # Vercel + Neon + Render deployment configuration notes
│   ├── PERFORMANCE.md              # [planned by Agent B] Query EXPLAIN notes & load test capacity
│   ├── PROJECT_BRIEF.md            # Frozen v1.1 single-source-of-truth specification
│   ├── RUNBOOK.md                  # Operational incident response runbooks
│   ├── SLO.md                      # Service Level Objectives, burn-rate policy & alert mapping
│   ├── STRUCTURE.md                # This file: directory tree and module responsibilities
│   ├── TASKS_B.md                  # Agent B task ledger
│   ├── TASKS_C.md                  # Agent C task ledger
│   ├── THIRD_PARTY.md              # Third-party attribution and license register
│   └── openapi.yaml                # [planned by Agent B] OpenAPI 3.1 API specification
├── loadtest/                       # k6 open-model load testing scripts and results
├── public/                         # Static frontend served directly by Vercel CDN
│   ├── css/app.css                 # Application styles and theme variables
│   ├── js/
│   │   ├── views/
│   │   │   ├── analyze.js          # Analyze input view (paste, GitHub URL, zip)
│   │   │   └── progress.js         # Job advance polling & progress view
│   │   ├── api.js                  # Fetch wrapper with Clerk token attachment & error parsing
│   │   ├── app.js                  # Application bootstrap
│   │   ├── auth.js                 # Clerk JS SDK loader & user menu state
│   │   ├── router.js               # Client-side hash/path view router
│   │   └── state.js                # Client state store
│   ├── legacy/                     # Archived prototype files (index.html, script.js, style.css)
│   ├── mock/                       # Mock JSON fixtures for ?mock=1 frontend development
│   ├── LIBS.md                     # Pinned CDN library versions and SRI/CSP notes
│   ├── TESTIDS.md                  # Stable data-testid selectors for E2E tests
│   └── index.html                  # Main SPA entry HTML
├── scripts/                        # Automation scripts (verify_all.sh, smoke.sh, etc.)
├── tests/
│   ├── contract/                   # [planned by Agent B] OpenAPI & JSON Schema contract tests
│   ├── e2e/                        # Playwright browser smoke tests
│   ├── eval/                       # [planned by Agent B] 30+ golden symbol evaluation harness
│   ├── fakes/                      # [planned by Agent B] Test doubles and fixture servers
│   ├── fixtures/                   # [planned by Agent B] Sample Python repos (cycles, broken, etc.)
│   ├── integration/                # [planned by Agent B] Postgres-backed integration & crash tests
│   ├── property/                   # [planned by Agent B] Hypothesis property-based tests
│   ├── security/
│   │   └── test_auth.py            # Clerk JWT, authorized-party, and ENV=production guard tests
│   └── unit/
│       ├── test_health.py          # /api/health and unknown-route problem+json unit tests
│       └── test_security_basic.py  # Redaction, SSRF, zip safety, wrapping, and header tests
├── .env.example                    # Complete list of environment variables with safe placeholders
├── .importlinter                   # Module boundary contracts enforced by lint-imports
├── .pre-commit-config.yaml         # Local pre-commit hooks
├── AGENTS.md                       # Agent ownership, commands, and safety rules
├── Makefile                        # Standard targets for tests, lint, architecture, and smoke
├── README.md                       # Project overview, measured results, failure matrix, scope
├── pytest.ini                      # Pytest configuration
├── render.yaml                     # Render fallback deployment manifest
├── requirements.txt                # Pinned runtime Python dependencies
└── vercel.json                     # Vercel routing (/api/* -> api/index.py), region, maxDuration
```

---

## Module Responsibilities Summary

| Area | Owner | Responsibility |
| :--- | :--- | :--- |
| `api/index.py`, `vercel.json`, `render.yaml` | Agent C | Serverless/PaaS entrypoints, static/API routing, `maxDuration=60`, `iad1` region. |
| `app/__init__.py`, `app/config.py`, `app/errors.py`, `app/routes.py` | Agent B | Flask app factory, env validation (`ENV=production` requires `AUTH_MODE=clerk`), RFC 9457 error formatting, core API routes. |
| `app/auth/` | Agent C | Networkless Clerk JWT verification (`CLERK_JWT_KEY` + `CLERK_AUTHORIZED_PARTIES`), dev-mode `X-Dev-User` header (local only), `GET /api/config` & `GET /api/me`. |
| `app/security/` | Agent B | Secret redaction, SSRF-safe GitHub URLs & redirects, zip bomb/slip/symlink protection, prompt delimiter wrapping, security headers, client IP hashing. |
| `app/analysis/` `[planned by Agent B]` | Agent B | `ast.parse`-only symbol/edge extraction, per-file error isolation, `networkx` SCC condensation, dependency levels, PageRank, dead-code & coverage metrics. |
| `app/ingest/` `[planned by Agent B]` | Agent B | Paste, 4 MB zip upload, and GitHub zipball ingestion applying `app.security` guards and size/file caps. |
| `app/llm/` `[planned by Agent B]` | Agent B | Multi-provider adapters (Gemini, Groq, Cerebras, OpenRouter), fake provider, circuit-breaker router, constrained JSON prompts, AST-fact verifier. |
| `app/pipeline/` `[planned by Agent B]` | Agent B | Lease-based `FOR UPDATE SKIP LOCKED` job advance, level-by-level execution, `doc_cache` single-flight lookup, poison-symbol parking, load shedding. |
| `app/render/` `[planned by Agent B]` | Agent B | Offline deterministic doc generation, escaped Mermaid diagrams pruned by PageRank, Markdown/JSON/HTML exports. |
| `app/db/` `[planned by Agent B]` | Agent B | `psycopg3` Neon pool, SQL migrations, constraints/indexes, job/symbol/cache/audit persistence. |
| `public/` | Agent C | Zero-build vanilla HTML/CSS/ES module SPA, Clerk browser integration, mock mode (`?mock=1`), Mermaid & sanitized Markdown rendering. |
