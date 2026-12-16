# ADR-008: RFC 9457 `problem+json`, `Idempotency-Key`, and ETags

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
Clients (the SPA frontend, `scripts/smoke.sh`, and Schemathesis fuzzing) need predictable error envelopes, safe retries on network blips during `POST /api/analyze`, and bandwidth-efficient polling on read endpoints (`GET /api/jobs/{id}`, `tree`, `graph`, `symbols`).

## Decision
Standardize the HTTP contract around three web standards:
1. **RFC 9457 Problem Details (`application/problem+json`):** Every error response includes `type`, `title`, `status`, `detail`, `code`, `request_id`, and safe extension members (e.g., `retry_after_seconds`, `file`, `line`). Stack traces, SQL, filesystem paths, and secrets are stripped (`app/errors.py`, `app/security/hygiene.py`).
2. **`Idempotency-Key` on `POST /api/analyze`:** Stored in `idempotency_keys` scoped to `(user_id or client_hash, key)` for 24 hours. Identical key + body returns the original response; identical key + different body returns `409 IDEMPOTENCY_CONFLICT`.
3. **Strong `ETag` + `If-None-Match` (`304 Not Modified`):** Read endpoints for job data emit strong ETags with `Cache-Control: private, no-cache`, while every response echoes/generates `X-Request-ID`.

## Alternatives Considered
1. **Ad-hoc `{ "error": "..." }` JSON envelopes:** Forces brittle string matching in the frontend and fails OpenAPI/Schemathesis contract consistency.
2. **No idempotency keys (rely on client not retrying):** Causes duplicate jobs and wasted LLM/DB work when mobile or serverless clients retry timed-out `POST /api/analyze` calls.

## Consequences
- **Positive:** Machine-readable error handling (`AC-30`, `AC-31`, `AC-32`), safe concurrent retries (10 identical concurrent POSTs create 1 job), and reduced payload transfer during UI polling.
- **Negative:** Requires maintaining `idempotency_keys` cleanup (24h TTL) and deterministic ETag computation on job read endpoints.
