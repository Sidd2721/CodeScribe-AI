# Operational Runbooks

## 1. Neon Database Unreachable
- **Symptom**: `/api/health` returns `{"status": "ok", "db": "down"}` or Postgres-backed routes return `500`.
- **Diagnosis**: Check `DATABASE_URL` in Vercel env vars (must be the `-pooler` Neon hostname with `?sslmode=require`). Check Neon console for compute suspension or quota limits (SQLSTATE `53000`).
- **Mitigation**: Verify connection string, run pending migrations in `migrations/`, and confirm `/api/health` returns `"db": "ok"`.

## 2. LLM Provider Outage / Quota Exhaustion
- **Symptom**: `degraded_share` rises; jobs complete as `done_degraded` with offline AST docs.
- **Diagnosis**: Inspect `/api/health` `providers` map and `/api/status` `provider_mix`.
- **Mitigation**: Circuit breakers automatically cool down and fail over across Gemini, Groq, Cerebras, and OpenRouter. For emergency cost/incident containment, set `ENABLE_AI=false` in Vercel to force deterministic offline mode globally without downtime.

## 3. Worker Overload (503)
- **Symptom**: `POST /api/jobs/{id}/advance` returns `503 OVERLOADED` with `Retry-After`.
- **Diagnosis**: Active leased symbols exceed `OVERLOAD_MAX_LEASED` (default `40`).
- **Mitigation**: Clients automatically back off per `Retry-After`. If sustained, inspect stuck leases (`locked_until < now()`) or tune `ADVANCE_CONCURRENCY` / `OVERLOAD_MAX_LEASED`.

## 4. Clerk Authentication Failures
- **Symptom**: Signed-in users receive `401 UNAUTHENTICATED`.
- **Diagnosis**: Verify `CLERK_JWT_KEY` (PEM public key), `CLERK_PUBLISHABLE_KEY`, and `CLERK_AUTHORIZED_PARTIES` (must match the exact origin URL, e.g. `https://codescribe-ai.vercel.app`).
- **Mitigation**: Update `CLERK_AUTHORIZED_PARTIES` in Vercel and redeploy. Never set `AUTH_MODE=dev` in `ENV=production` (the app refuses to start).
