# ADR-0006: Offline Degradation Tier

## Context
LLM providers experience rate limits, outages, or daily budget exhaustion, and anonymous users should not consume AI quota.

## Decision
Provide a deterministic AST-only offline documentation generator (`app/render/offline.py`) as both Quick mode and the automatic fallback tier when AI fails or `ENABLE_AI=false`.

## Alternatives Considered
- **Hard 503 failure when providers fail**: Leaves users with zero documentation during provider outages.

## Consequences
- Users always receive usable docs and Mermaid diagrams, with explicit `done_degraded` / `offline` provenance.
