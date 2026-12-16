# CodeScribe AI — project report

## Executive definition

CodeScribe AI is a Python-repository documentation system. It converts source
files into navigable technical documentation by combining deterministic static
analysis with carefully constrained AI explanations. Deterministic facts remain
the authority: AI is an explanatory layer, never the source of truth.

## Problem statement

Understanding an unfamiliar Python repository requires repeated manual work:
finding modules, tracing imports and calls, identifying entry points, checking
parameters and return types, locating cycles, and writing documentation that
will remain consistent as code changes. Existing documentation may be stale,
while a raw LLM summary can be fluent but factually unsafe. Repositories also
contain untrusted input and accidental credentials, so a documentation tool
must not execute analyzed code or leak source to providers without controls.

The project solves this by establishing a deterministic fact graph first,
redacting secrets, passing delimited facts to an LLM, validating the response,
scoring it against source facts, and falling back to offline docs whenever the
AI path is invalid or unavailable. This creates a useful result across both
happy paths and failure paths.

## Functional flow

```text
paste / GitHub zipball / zip upload
        -> URL/archive/input security gates
        -> AST-only per-file analysis and fault isolation
        -> graph, SCC, levels, PageRank, insights
        -> quick offline docs OR standard resumable AI pipeline
        -> JSON schema parse/repair + deterministic grounding verifier
        -> offline replacement when unsafe
        -> tree, symbols, diagrams, exports, history and metrics
```

The system keeps the analyzed source out of normal exports and does not run,
import, compile, or inspect it. A syntax failure in one repository file is
reported as a file error while other files continue when possible.

## Major components

- `app/analysis/`: AST facts, per-file errors, symbol identities, confidence-
  labeled edges, complexity and entry-point facts.
- `app/analysis/graph.py`: dependency direction, strongly connected component
  condensation, dependency-first levels, PageRank, cycles, coverage and dead
  code candidates.
- `app/security/` and `app/ingest/`: redaction, prompt wrapping, trusted
  fingerprinting, GitHub URL/redirect validation, bounded zip inspection and
  import caps.
- `app/llm/`: provider adapters, fake modes, router controls, prompt schema,
  repair/fallback, verifier and grounding badges.
- `app/pipeline/`: cache keys, bounded advance execution, leases, retries,
  poison-symbol handling and fault-injection hooks. The local implementation
  is in-memory; production-grade normalized Postgres claiming remains an
  identified gap in the backend audit.
- `app/db.py` and `migrations/`: psycopg pooling, parameterized SQL, Neon
  migrations, jobs, usage, rate-limit buckets, audit records and LLM usage.
- `app/auth/`: Clerk context, authorized-party enforcement, networkless JWT
  verification and protected-route policy.
- `app/render/` and `public/`: offline docs, Mermaid output, escaped export
  bundles and the vanilla frontend.

## Technology stack

Python 3.11+, Flask, NetworkX, Python AST, psycopg 3, Neon Postgres, httpx,
Clerk, ClerkJS, Gemini, Groq, Cerebras, OpenRouter, vanilla HTML/CSS/ES
modules, Mermaid, DOMPurify, pytest, Hypothesis, Ruff, mypy, Spectral,
Schemathesis, mutmut, Playwright, k6, Vercel and GitHub Actions.

## Users and use cases

- Maintainers can produce a first-pass architecture map for an unfamiliar
  Python codebase.
- Teams can review dependency cycles, central symbols, entry points and
  generated API references before onboarding or refactoring.
- Developers can request AI explanations with provider provenance and
  grounding evidence rather than accepting unverified prose.
- Security-conscious organizations can use quick/offline mode without sending
  source to an LLM and can export or erase their account data.
- Operators can inspect health, provider mix, latency, degradation and cost
  estimates, then disable AI without taking deterministic analysis offline.

## Security and privacy model

The input boundary rejects hostile URLs, untrusted redirects, archive traversal,
symlinks, special files, oversized entries and high compression ratios. Secrets
are redacted before storage or provider calls, prompt input is delimited, and
AI output is schema-validated and verified. The browser sanitizes Markdown,
Mermaid runs in strict mode, and exports escape content. Clerk tokens are
verified server-side; user IDs are taken from verified claims, not request
fields. Rate limits use salted trusted-peer fingerprints or user identity and
ignore spoofable forwarded headers. Real environment values are ignored by
Git and are not documented here.

## Integrations and configuration

Clerk is integrated with the existing Flask/vanilla architecture through the
current ClerkJS browser flow and `clerk-backend-api`; this repository is not a
Next.js application, so `@clerk/nextjs`, `proxy.ts`, and `app/layout.tsx` were
not introduced. Neon is linked to the configured project/production branch,
with the pooled `DATABASE_URL` intended for app traffic and the unpooled URL
used for migrations/admin checks. The Neon skill files are installed under
`.agents/skills/`, and the Neon MCP entry is registered in the Codex config.

## Verification and current condition

The final local audit recorded 56 unit, 19 integration, 3 contract, 6
property, 63 security, and 1 eval test passing, with Ruff and the local API
smoke passing. Neon migration/read smoke returned `neon-migration-ok` without
printing credentials. The benchmark dry-run wrote five planned result rows.

The remaining limitations are explicit: a live Vercel deployment and browser
smoke need hosting/tool credentials, a shared Postgres CI service is required
for normalized-row integration evidence, and mutmut/mypy/import-linter/
Spectral/Schemathesis/Playwright/k6 were not all available in the local
environment. The backend self-audit in `docs/B_REPORT.md` is the authoritative
task-by-task record.

## Improvement roadmap

1. Finish normalized Postgres job/symbol persistence and `FOR UPDATE SKIP
   LOCKED` claiming, then verify with a disposable Postgres CI database.
2. Run the complete CI supply-chain, API-fuzz, mutation and browser checks.
3. Deploy a Vercel preview with Clerk authorized parties and Neon environment
   variables, then run the live smoke flow.
4. Add measured k6 capacity data, real (opt-in) provider cost rows, and
   benchmark runs fetched through immutable full commit SHAs.
5. At 10x load, tune pool/concurrency and add read replicas; at 100x, move
   long AI work to dedicated workers and partition usage/audit tables.

## Explicit out of scope

Kubernetes, Argo, Kafka/Redpanda, CDC/outbox infrastructure, Temporal/DBOS,
private repository support, non-Python languages, executing analyzed code,
self-built authentication, and a microservice split are intentionally excluded
from this project version. The architecture records the reasons and safer
alternatives.
