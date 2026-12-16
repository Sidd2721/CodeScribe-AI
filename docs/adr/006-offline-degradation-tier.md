# ADR-006: Offline Deterministic Documentation Tier

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
External LLM providers experience 429 rate limits, regional outages, and daily budget caps. Additionally, anonymous users in `quick` mode or environments with `ENABLE_AI=false` should still receive complete, navigable documentation without consuming LLM quota.

## Decision
Maintain a **deterministic offline documentation tier** in `app/render` that synthesizes structured `doc` objects purely from AST facts and `networkx` graph metrics (signatures, parameters, type annotations, defaults, existing docstrings, `raises`, callers/callees, PageRank, and dependency levels):
- **Quick mode (`mode=quick`):** Uses the offline tier synchronously during `POST /api/analyze`, returning `200 OK` immediately.
- **Standard mode fallback:** Serves as the final tier in the LLM router when all providers are unhealthy/budget-exhausted, when `ENABLE_AI=false`, when JSON repair fails, or when a symbol hits `MAX_ATTEMPTS` (3).
- **Job status:** Jobs with one or more offline-fallback symbols finish as `done_degraded` rather than `failed`, guaranteeing usable output.

## Alternatives Considered
1. **Fail the job (`503` or `status='failed'`) when LLM providers are down:** Leaves users with nothing after uploading a repository and makes anonymous quick mode impossible without free LLM spend.
2. **Return raw AST JSON to the UI:** Forces frontend rendering logic to duplicate prose synthesis and breaks the uniform `doc` schema contract.

## Consequences
- **Positive:** Users always receive usable docs and valid Mermaid diagrams (`AC-08`, `AC-55`); zero-cost anonymous `quick` mode; clean kill switch (`ENABLE_AI=false`) for incidents or cost control.
- **Negative:** Offline prose is template-driven and less idiomatic than LLM-generated summaries, which is surfaced transparently via `doc_tier: "offline"` and `done_degraded` status.
