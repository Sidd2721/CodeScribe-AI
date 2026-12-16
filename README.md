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

- Local verification currently passes: `pytest -q` reports 150 passed and 1
  skipped; Ruff, the build validator, and the in-process smoke flow also pass.
- Neon project initialization, MCP registration, skills installation, schema
  migration, and a live standard-job smoke check are complete. The smoke
  verified normalized symbol persistence, lease advancement, and cleanup.
  Runtime
  secrets remain in ignored environment files or hosting settings, never in
  Git.
- The current branch is a backend/integration branch. Live Vercel deployment,
  a shared Postgres CI run, mutation execution, k6 measurements, and full
  hosted Spectral/Schemathesis verification still require the
  corresponding external tools or hosting credentials. See
  [docs/B_REPORT.md](docs/B_REPORT.md) and
  [docs/ACCEPTANCE_REPORT.md](docs/ACCEPTANCE_REPORT.md) for the exact gaps.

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
- **Unit, Contract, Property, Security, Mock Schemas**: Executed via `scripts/verify_all.sh` (see `docs/ACCEPTANCE_REPORT.md` for exact observed counts).
- **k6 Load Test / Benchmark / Mutation**: Scripts provided in `loadtest/k6_load.js`; live numbers pending deployment & B-19..B-22 completion (not fabricated).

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
