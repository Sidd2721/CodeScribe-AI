# ADR-0008: RFC 9457 Problem Details and Idempotency-Key

## Context
Clients need machine-readable error envelopes and safe retries on `POST /api/analyze`.

## Decision
Return `application/problem+json` with `type`, `title`, `status`, `detail`, `code`, `request_id` (`X-Request-ID` on every response), and support `Idempotency-Key` (409 `IDEMPOTENCY_CONFLICT` on body mismatch).

## Alternatives Considered
- **Ad-hoc `{error: "..."}` JSON**: Inconsistent across endpoints and lacks standard retry/extension metadata.

## Consequences
- Uniform frontend error rendering and OpenAPI 3.1 schema validation.
