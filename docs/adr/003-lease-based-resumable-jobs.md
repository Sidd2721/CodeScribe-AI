# ADR-003: Lease-Based `FOR UPDATE SKIP LOCKED` Resumable Jobs

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
Generating AI documentation for a repository with up to `MAX_SYMBOLS` (1,500) symbols exceeds Vercel's 60-second `maxDuration` limit. Furthermore, symbols must be processed in dependency-first topological order (level `L` completes before `L+1` starts so dependent prompts can reference dependency summaries), and concurrent `POST /api/jobs/{id}/advance` calls or mid-flight crashes must never duplicate LLM calls or corrupt progress.

## Decision
Implement a **lease-based, time-boxed resumable job pipeline** directly in Postgres:
- `POST /api/analyze` persists the job and all `symbols` with `status='pending'` and their topological `level`.
- `POST /api/jobs/{id}/advance` runs for at most `ADVANCE_BUDGET_SECONDS` (default `40s`), claiming batches of pending or expired-lease symbols (`status='leased' AND locked_until < now()`) in the lowest incomplete level using `UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED LIMIT n) RETURNING ...`.
- Each symbol is persisted immediately upon completion. After `MAX_ATTEMPTS` (3) failures, a poison symbol is parked as `failed` with an offline doc so the job continues (`done_degraded`).
- If total leased symbols across all jobs exceed `OVERLOAD_MAX_LEASED` (40), the endpoint sheds load with `503 OVERLOADED` and `Retry-After`.

## Alternatives Considered
1. **Temporal / DBOS / Restate:** Durable execution engines solve crash recovery natively, but require running external workflow servers or adopting a heavy SDK/runtime model. Explicitly out of scope.
2. **Background threads or Vercel `waitUntil`:** Unbounded background execution risks silent termination at the 60s serverless ceiling without clean client-visible progress or backpressure.

## Consequences
- **Positive:** Zero extra infrastructure; idempotent, crash-safe execution; natural backpressure via `OVERLOAD_MAX_LEASED`; deterministic progress reporting (`done/total`, `next_poll_ms`).
- **Negative:** Requires client-driven polling of `/api/jobs/{id}/advance` during `standard` mode and careful tuning of `LEASE_SECONDS` (60s) vs `ADVANCE_BUDGET_SECONDS` (40s) to avoid premature lease expiry.
