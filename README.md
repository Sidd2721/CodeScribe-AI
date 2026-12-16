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
