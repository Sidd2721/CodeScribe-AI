# ADR-0002: Postgres as Queue and Rate Limiter Instead of Redis

## Context
The system needs job/symbol work claiming, rate limiting, and idempotency keys in a serverless environment.

## Decision
Use Neon Postgres for all state: `symbols` table with `FOR UPDATE SKIP LOCKED` as the work queue, `rate_limits` token bucket, and `idempotency_keys`.

## Alternatives Considered
- **Upstash Redis + Postgres**: Adds a second stateful service, cross-store consistency edge cases, and extra credentials.

## Consequences
- Single transactional database; zero split-brain between job state and queue state.
- Slightly higher per-operation latency than in-memory Redis, mitigated by Neon pooled connections and indexes.
