# ADR-0003: Lease-Based Resumable Jobs Instead of Temporal or DBOS

## Context
LLM documentation of large repositories exceeds Vercel's 60-second serverless function timeout.

## Decision
Implement time-boxed, lease-based `POST /api/jobs/{id}/advance` batches (`ADVANCE_BUDGET_SECONDS=40`, `LEASE_SECONDS=60`) with `FOR UPDATE SKIP LOCKED`.

## Alternatives Considered
- **Temporal / DBOS / Restate**: Requires external workflow servers or durable execution workers not suited to a single Vercel Python function.

## Consequences
- Serverless-safe and crash-resilient: expired leases are reclaimed automatically.
- Requires the client to poll `advance` respecting `next_poll_ms`.
