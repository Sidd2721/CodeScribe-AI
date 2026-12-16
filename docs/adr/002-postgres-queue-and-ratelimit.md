# ADR-002: Postgres as Job Queue and Token-Bucket Rate Limiter

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
Standard AI documentation jobs require a durable work queue (`symbols` partitioned by dependency level) and atomic per-client/per-user rate limiting (`rate_limits` and `user_usage`). In a serverless environment, adding a separate Redis/Upstash or Kafka/Redpanda cluster introduces another managed service, extra network hops, split-brain failure modes, and additional credentials.

## Decision
Use **Neon Serverless Postgres** (via `psycopg[binary,pool]` and Neon's `-pooler` endpoint) as the single stateful store for:
1. **Job & Symbol Queue:** The `jobs` and `symbols` tables hold job state, dependency levels, lease timestamps, and retry counters.
2. **Atomic Rate Limiting:** The `rate_limits` table implements a Postgres token bucket (`client_key`, `tokens`, `updated_at`) updated atomically in SQL, alongside `user_usage` for daily AI job quotas.
3. **Caching, Idempotency & Audit:** `doc_cache`, `idempotency_keys`, `provider_usage`, `llm_calls`, and `audit_log` all live in the same transactional database.

## Alternatives Considered
1. **Redis / Upstash for rate limiting and queueing:** Fast in-memory operations, but adds a second infrastructure dependency, separate billing/failure domain, and lacks relational joins/foreign-key cascades (`ON DELETE CASCADE` for `DELETE /api/me/data`).
2. **Kafka / Redpanda + Transactional Outbox / Debezium CDC:** Overkill for single-region serverless workloads; explicitly out of scope.

## Consequences
- **Positive:** Single database to operate, back up, and migrate; transactional consistency between job creation, idempotency keys, and symbol rows; trivial `DELETE /api/me/data` erasure via foreign-key cascades.
- **Negative:** Higher per-operation latency than in-memory Redis (mitigated by pooled Neon connections and indexed queries) and potential row contention under high concurrency (mitigated by `SKIP LOCKED` and single-flight cache inserts).
