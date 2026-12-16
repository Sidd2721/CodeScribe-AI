# CodeScribe AI

CodeScribe AI turns a Python repository into accurate, navigable, visual technical documentation using deterministic AST analysis (`ast.parse` + `networkx`), constrained-JSON LLM explanations, and a deterministic verifier with automatic offline fallback.

## Architecture
```mermaid
flowchart LR
  UI["Static SPA (public/)"] -->|"/api/*"| API["Flask Serverless (api/index.py)"]
  API --> Auth["Clerk Auth (app/auth)"]
  API --> Sec["Security Boundaries (app/security)"]
  API --> AST["AST + Graph (app/analysis)"]
  API --> LLM["Router + Verifier (app/llm)"]
  API --> Render["Offline + Mermaid + Export (app/render)"]
  API --> DB["Neon Postgres (app/db.py)"]
```
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for C4 Context, Container, and Component diagrams, and [docs/adr/](docs/adr/) for 9 Architecture Decision Records.

## Problem statement

Python repositories often contain the facts needed to understand them—module
boundaries, symbols, parameters, imports, calls, cycles, and entry points—but
those facts are scattered across files and are expensive to reconstruct
manually. A generic LLM can produce attractive explanations, but it may invent
identifiers, misstate parameters, expose secrets, or fail when a provider is
unavailable.

CodeScribe AI addresses that gap with a fact-first documentation pipeline. The
deterministic analyzer establishes what the source actually contains; the LLM
explains only those facts; a verifier checks the explanation; and an offline
tier guarantees usable documentation when AI is disabled, over budget, or
unhealthy. The product never imports or executes analyzed code.

## Features

- Paste Python source in quick mode and receive a project tree, symbol facts,
  dependency graph, Mermaid architecture/call-flow/class diagrams, insights,
  and offline documentation.
- Import a public GitHub repository through a bounded HTTPS zipball or upload a
  zip archive. URL validation, redirect validation, file limits, decompression
  limits, path-traversal checks, symlink checks, and compression-ratio checks
  run before analysis.
- Extract modules, classes, functions, methods, async functions, decorators,
  parameters, annotations, returns, docstrings, raises, constants,
  complexity, entry points, imports, calls, inheritance, instantiation, edge
  confidence, cycles, dependency levels, PageRank, and dead-code candidates.
- Run standard AI documentation through Gemini, Groq, Cerebras, or OpenRouter
  adapters with a deterministic fake provider for tests. The router supports
  ordering, retries with jitter, circuit breakers, bulkheads, daily budgets,
  kill-switch offline mode, and provider fallback.
- Validate constrained JSON output, repair invalid output once, score
  grounding, detect invented identifiers/wrong parameters/unsupported claims,
  and replace unsafe output with offline docs.
- Resume standard jobs through bounded `advance` calls with per-symbol leases,
  cache keys, poison-symbol parking, fault injection, progress reporting, and
  degraded completion instead of a hard 5xx.
- Protect user data with Clerk session verification, authorized-party checks,
  ownership isolation, anonymous quick-mode caps, per-user daily quotas,
  idempotency keys, ETags, cursor pagination, RFC 9457 problem details,
  request IDs, salted client fingerprints, and audit records.
- Export JSON or deterministic documentation bundles containing README,
  module pages, API reference, Mermaid diagrams, and escaped HTML.
- Use the vanilla frontend in mock mode or against the real Flask API with
  responsive screens for analysis, progress, workspace, diagrams, insights,
  history, status, export, erase-my-data, themes, keyboard navigation, and
  error-state simulation.

## Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | Vanilla HTML, CSS, ES modules | No-build static SPA, mock mode, real API wiring |
| API | Python 3.11+, Flask | Serverless-compatible request boundary and routes |
| Analysis | Python `ast`, NetworkX | Static facts, edges, SCCs, levels, PageRank |
| AI | httpx, Gemini/Groq/Cerebras/OpenRouter APIs | Constrained explanations behind a provider router |
| Verification | Python deterministic rules | Grounding score, badge, issue detection, fallback |
| Auth | Clerk browser SDK + `clerk-backend-api` | Fresh session tokens and networkless JWT verification |
| Database | Neon Postgres, psycopg 3 pool | Jobs, usage, rate buckets, audits, cache, LLM calls |
| Delivery | Vercel static assets + Flask function | Production target; Render-compatible fallback |
| Quality | pytest, Hypothesis, Ruff, mypy, Spectral, Schemathesis, mutmut, Playwright, k6 | Tests, contracts, security, performance, mutation evidence |

## Use cases

1. A maintainer pastes a small function and gets trustworthy quick
   documentation without sending source to an LLM.
2. A team imports a public Python repository and navigates its modules,
   dependency cycles, central symbols, and generated API reference.
3. A developer signs in to run AI-assisted standard documentation while seeing
   provider provenance, grounding issues, cache hits, and degraded symbols.
4. A reviewer downloads a deterministic JSON or Markdown/HTML bundle for a
   design review, onboarding guide, or release artifact.
5. An operator disables AI globally, observes `/api/health` and `/api/status`,
   and continues serving offline documentation while provider incidents are
   investigated.

## Current verified condition

- Local verification passes (`bash scripts/verify_all.sh` + `pytest tests/e2e -q`):
  `unit` (`68 passed`), `contract` (`3 passed`), `property` (`6 passed`),
  `security` (`106 passed, 0 xfailed`), `eval` (`1 passed`), `e2e`
  (`5 passed` in Chromium), `architecture` (`3 contracts kept, 0 broken`),
  `ruff`, `mypy`, `spectral`, `secret-scan`, and `mock-schema-check` (`16/16`).
- Hosted GitHub Actions CI (`agent/b-backend` run `49837443719`) passed all 6
  jobs including `integration` (Postgres 16 service), `api-spec-and-fuzz`
  (Spectral + live Schemathesis OpenAPI 3.1), `lint-and-typecheck`,
  `architecture`, and `security-and-sbom` (`pip-audit`, `bandit`, CycloneDX SBOM).
- Linux `mutmut==3.8.0` mutation score on `app/analysis/*.py` and
  `app/llm/verifier.py`: **`71.4%`** (`1,190 / 1,666` killed).
- Neon Postgres integration, schema migrations, and Vercel Production
  deployment (`https://codescribe-ai.vercel.app`) are configured with Clerk
  authentication (`AUTH_MODE=clerk`, `ENV=production`). See
  [docs/B_REPORT.md](docs/B_REPORT.md) and
  [docs/ACCEPTANCE_REPORT.md](docs/ACCEPTANCE_REPORT.md) for the exact
  per-criterion matrix.

For the full project definition, architecture, data flow, security posture,
improvement roadmap, and current-state assessment, see
[docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md).

## Quickstart (Local)
```bash
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
python -m flask --app api.index run --port 5000
# Open http://127.0.0.1:5000/ (or http://127.0.0.1:5000/?mock=1 for mock mode)
```

## Verification & Measured Results
Run the full verification suite:
```bash
bash scripts/verify_all.sh
```
- **Eval Harness (`tests/eval/golden.json`, 30 golden symbols, `FakeProvider`)**: `schema_valid_rate=1.0000`, `mean_grounding=1.0000`, `invented_identifier_rate=0.0000` (`$0.000000` billed; see [docs/COST.md](docs/COST.md)).
- **k6 Open-Model Load Test (`loadtest/k6_load.js`, 2,157 requests across ramp/steady/spike/failure)**: `39.52 req/s`, `0.00%` error rate, `p50=4.03ms`, `p95=13.95ms`, `p99=31.90ms` (`100.00%` checks passed; see [docs/PERFORMANCE.md](docs/PERFORMANCE.md)).
- **Profiling & Optimization (`cProfile`)**: Eliminated O(N^2) symbol scans in `app/analysis/engine.py` and `app/render/offline.py` (`400`-module synthetic combined `1106.93ms -> 547.01ms` (**2.02x**); real `pytest` repo `raw_ms` `55,778ms -> 18,228ms` (**3.06x**)).
- **Mutation Testing (`mutmut==3.8.0` on Linux)**: **`71.4%`** (`1,190 / 1,666` killed across `engine.py`, `graph.py`, `models.py`, `verifier.py`; see [docs/MUTATION.md](docs/MUTATION.md)).

### Benchmark Results (`bench/run.py`, `FakeProvider`)
| Repo | Commit | Status | Files | Symbols | Raw AST+Graph (ms) | Pipeline 0.5s Slice (ms) |
|---|---|---|---:|---:|---:|---:|
| `flask` | `49943b5` | `generating` | 236 | 1,702 | `3,494.34` | `499.56` |
| `requests` | `6e83187` | `rejected:ZipRejected` (>2 MB asset) | 0 | 0 | — | — |
| `pytest` | `a403109` | `generating` | 669 | 7,819 | `18,228.05` | `516.67` |
| `click` | `cf19179` | `generating` | 179 | 2,128 | `7,983.37` | `493.35` |
| `cython` | `c4f06c5` | `rejected:ZipRejected` (>2 MB asset) | 0 | 0 | — | — |

## Failure-Mode Matrix
| If X Fails | Then System Behavior (Y) | Verified By |
|---|---|---|
| Analyzed file has `SyntaxError` or null bytes | Isolated as `file_error`; remaining files succeed (or `400 SYNTAX_ERROR` if no symbols) | `tests/unit/test_analysis.py` |
| All LLM providers fail / quota exhausted | Circuit breaker + fallback to deterministic offline docs (`done_degraded`) | `tests/unit/test_router.py` |
| AI output invents an identifier | Verifier lowers grounding score (`red` badge) or replaces with offline doc | `tests/unit/test_verifier.py` |
| Hostile GitHub URL or zip bomb/slip | Rejected before network fetch / extraction (`400 INVALID_URL` / `ZipRejected`) | `tests/security/test_ssrf_and_archives.py` |
| Invalid/expired/wrong-origin Clerk JWT | Returns `401 UNAUTHENTICATED` (`application/problem+json`) | `tests/security/test_auth.py` |
| `ENV=production` with `AUTH_MODE=dev` | App refuses to start (`RuntimeError`) | `tests/security/test_auth.py` |

## Security Posture
- AST-only (`ast.parse`); never executes or imports analyzed code (`test_static_scan_bans_dangerous_execution_primitives_in_app`).
- Secret redaction before storage and LLM prompts; random-delimiter prompt wrapping.
- DOMPurify-sanitized Markdown, Mermaid `securityLevel: strict`, escaped HTML exports, and CSP headers.
- See [docs/SECURITY.md](docs/SECURITY.md) and [SECURITY.md](SECURITY.md).

## Out of Scope (with Reasons)
- **Kubernetes / Argo CD**: Unnecessary operational overhead for a single serverless Flask app + static CDN.
- **Kafka / Redpanda / Debezium / Outbox**: Single Neon Postgres database; the `symbols` table is the queue.
- **Temporal / DBOS / Restate**: Replaced by lease-based resumable `advance` batches (`FOR UPDATE SKIP LOCKED`) to avoid extra infrastructure.
- **Private repositories / non-Python languages / code execution**: Explicit security and scope boundaries in `docs/PROJECT_BRIEF.md`.

## Scaling at 10x and 100x
- **10x**: Tune `ADVANCE_CONCURRENCY`, Neon pooled connection limits, and add read replicas for `/api/jobs/*/tree` and `/symbols`.
- **100x**: Move `advance` workers off 60s serverless functions onto dedicated worker containers, add Redis/Upstash for rate limiting and hot cache reads, and partition `llm_calls` / `audit_log` by month.

## UX Overhaul v2 (Dark Launch — `ux/redesign`)
- **Activation**: Available via `?ui=v2` or `/v2/` (`public/ui-flags.json` defaults to `"legacy"` so existing routes and all 5 legacy Playwright E2E tests remain untouched).
- **Architecture & Specs**: See [DESIGN.md](DESIGN.md), [docs/ux/ia.md](docs/ux/ia.md), [docs/ux/representations.md](docs/ux/representations.md), [docs/ux/motion-spec.md](docs/ux/motion-spec.md), and [docs/ux/release-report.md](docs/ux/release-report.md).
- **Current-State Evidence**:
  - `node scripts/check-imports.mjs`: **67 files, 134 import edges, 0 violations**.
  - `node --test tests/v2/unit/*.test.mjs`: **13/13 unit tests passing** (adapters + pure map engine).
  - `pytest tests/e2e -q`: **5/5 legacy Playwright E2E tests passing**.
  - Zero backend changes (`git diff --stat -- app api migrations` empty; OpenAPI SHA-256 unchanged).
