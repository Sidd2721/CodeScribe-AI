# Operational Runbooks

This document provides step-by-step incident response procedures for CodeScribe AI (`AC-56`). Always preserve `X-Request-ID` from error responses when correlating Vercel function logs and `audit_log` entries.

---

## 1. DB Cold-Start / Neon Postgres Outage

**Symptoms:**
- `GET /api/health` returns `{"status": "ok", "db": "down", ...}` or `500 INTERNAL`.
- Vercel logs show `psycopg.OperationalError`, connection timeouts, or SSL handshake errors.
- Neon compute suspended on free/starter tier causing > 3s initial connect latency.

**Diagnosis:**
1. Check `GET https://<live-url>/api/health`.
2. Inspect Neon Console -> Project -> Monitoring / Operations for compute status, active connections, or storage quota limits.
3. Verify `DATABASE_URL` in Vercel Project Settings uses Neon's **pooled** hostname (`-pooler`) with `?sslmode=require`.

**Mitigation:**
1. If Neon compute was suspended and cold-starting, re-run `bash scripts/smoke.sh https://<live-url>` after 5–10 seconds; `app/db` retries once on cold start.
2. If connection exhaustion is occurring on `-pooler`, temporarily reduce `ADVANCE_CONCURRENCY` (e.g., `4` -> `2`) in Vercel env vars and redeploy.
3. If Neon is experiencing a regional outage (`us-east`), verify status at Neon's status page; communicate degraded availability (note: `GET /api/health` tolerates a missing DB without crashing the function).

**Verification:**
- `GET /api/health` returns `db: "ok"`.
- `POST /api/analyze` (`mode=quick`) returns `200 OK`.

---

## 2. LLM Provider Outage / 429 Rate Limits

**Symptoms:**
- `GET /api/status` shows elevated `degraded_share` or `error_rate`, or `/api/health` reports providers as `down` or `budget_exhausted`.
- `llm_calls` rows show `429` or timeout outcomes; jobs finish as `done_degraded`.

**Diagnosis:**
1. Query `GET /api/status` and `GET /api/health` to identify which provider (`gemini`, `groq`, `cerebras`, `openrouter`) is failing or exhausted.
2. Check provider dashboards for quota exhaustion or upstream incidents.

**Mitigation:**
1. **Automatic:** The router automatically trips the failing provider's circuit breaker and fails over to the next healthy provider, or falls back to the deterministic offline tier (`done_degraded`).
2. **Manual Kill Switch (if a provider is causing slow hangs near the 40s budget):**
   - Set `ENABLE_AI=false` in Vercel Environment Variables and trigger a redeploy (or remove only the failing provider's `*_API_KEY`).
   - All jobs will immediately use the deterministic offline tier (`AC-55`) with zero LLM latency.
3. **Budget Adjustment:** Update `DAILY_BUDGETS` if a legitimate traffic spike exhausted daily caps.

**Verification:**
- `POST /api/jobs/{id}/advance` completes well under `ADVANCE_BUDGET_SECONDS` (`40s`) without `5xx`.

---

## 3. Overload Shedding (`503 OVERLOADED`)

**Symptoms:**
- `POST /api/jobs/{id}/advance` returns `503` (`application/problem+json`, `code: "OVERLOADED"`) with a `Retry-After` header.
- Currently leased symbols across all jobs exceed `OVERLOAD_MAX_LEASED` (default `40`).

**Diagnosis:**
1. Check if a legitimate traffic spike or stuck/slow LLM provider is holding leases for the full `LEASE_SECONDS` (`60s`).
2. Inspect `GET /api/status` for `latency_ms.p95` and provider error rates.

**Mitigation:**
1. **Verify Clients Respect `Retry-After`:** The SPA polling loop (`public/js/views/progress.js`) backs off automatically; if an external script is hammering `/advance`, rate-limit or pause it.
2. **Release Pressure:**
   - If an upstream LLM provider is slow (causing leases to linger), set `ENABLE_AI=false` temporarily so symbols drain in milliseconds via offline docs.
   - If Neon and providers are healthy and capacity is available, raise `OVERLOAD_MAX_LEASED` (e.g., `40` -> `80`) carefully, keeping `ADVANCE_BUDGET_SECONDS` (`40s`) < Vercel `maxDuration` (`60s`).
3. **Wait for Lease Expiry:** Any crashed worker's leases automatically become claimable again after `LEASE_SECONDS` (`60s`).

**Verification:**
- `503 OVERLOADED` rate drops below 1% and `advance` p95 returns below `40s`.

---

## 4. Clerk Auth Failures

**Symptoms:**
- Signed-in users receive `401 UNAUTHENTICATED` (`application/problem+json`) on `/api/me`, `/api/jobs`, or `standard` mode `/api/analyze`.
- `app` refuses to start in production (`RuntimeError: AUTH_MODE=clerk is required when ENV=production`).

**Diagnosis:**
1. **Startup Crash:** Check Vercel runtime logs for `AUTH_MODE=clerk is required when ENV=production`. Verify `ENV=production` and `AUTH_MODE=clerk` are both set.
2. **Origin Mismatch (`azp`):** Check if `CLERK_AUTHORIZED_PARTIES` matches the **exact** browser origin (e.g., `https://codescribe.example.com` or the stable Vercel branch-alias URL). Preview URLs with random hashes will fail `azp` unless using the stable alias.
3. **Key Mismatch:** Verify `CLERK_JWT_KEY` is the exact PEM public key from the Clerk Dashboard (API Keys -> Show JWT public key) matching `CLERK_PUBLISHABLE_KEY` (`pk_live_...` for prod, `pk_test_...` for preview).
4. **CSP Block in Browser:** Check browser DevTools console for Content-Security-Policy violations blocking Clerk's JS SDK domain.

**Mitigation:**
1. Fix `CLERK_AUTHORIZED_PARTIES`, `CLERK_JWT_KEY`, or `AUTH_MODE=clerk` in Vercel Environment Variables and redeploy.
2. Never disable the `authorized_parties` check or set `AUTH_MODE=dev` in production.

**Verification:**
- `GET /api/config` returns `auth_mode: "clerk"` and expected `clerk_publishable_key`.
- Signed-in `GET /api/me` returns `200 OK` with `"signed_in": true` and `"user_id": "user_..."`.

---

## 5. Vercel Deployment Rollback (and Render Fallback)

**Symptoms:**
- Bad deployment causing `5xx` spike, broken static UI assets, or `413`/`500` regressions.

**Immediate Rollback (Vercel):**
1. Open **Vercel Dashboard -> Project -> Deployments**.
2. Locate the last known-good production deployment (tagged or previously verified with `scripts/smoke.sh`).
3. Click the **`...` menu -> Instant Rollback** (or **Promote to Production**).
4. Run `bash scripts/smoke.sh https://<live-url>` to confirm recovery.

**Render Fallback (if Vercel platform is unavailable):**
1. Open **Render Dashboard** for the `codescribe-ai` service defined in `render.yaml` (`api.index:app`, `healthCheckPath: /api/health`).
2. Ensure the same Neon pooled `DATABASE_URL`, `IP_HASH_SALT`, Clerk keys (`CLERK_PUBLISHABLE_KEY`, `CLERK_JWT_KEY`, `CLERK_AUTHORIZED_PARTIES` updated to include the Render origin), and LLM keys are configured.
3. Trigger a manual deploy on Render and run `bash scripts/smoke.sh https://<render-url>`.
