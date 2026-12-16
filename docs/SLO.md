# Service Level Objectives (SLOs) & Error-Budget Policy

This document defines the reliability targets, measurement windows, error-budget burn-rate policy, and alert-to-runbook mappings for CodeScribe AI (`AC-56`).

---

## 1. Service Level Indicators (SLIs) & Objectives (SLOs)

Measurement window: **30-day rolling window** (excluding explicitly scheduled database migrations).

| Service / Path | SLI | SLO Target | Notes |
| :--- | :--- | :--- | :--- |
| **API Availability** | Proportion of valid HTTP requests to `/api/*` returning non-`5xx` (excluding `503 OVERLOADED` intentional load-shedding during declared spikes, or counting all `5xx` for strict availability) | **99.5%** (30d error budget: **0.5%**, ~3.6 hours) | Upstream LLM outages must degrade to `done_degraded` (offline tier), never `5xx`. |
| **Read Latency** (`GET /api/jobs/{id}/*`, `/api/health`, `/api/config`) | Server-side request duration | **p50 <= 150 ms**<br>**p95 <= 600 ms** | Warm Neon pool; `ETag`/`If-None-Match` `304` responses target `< 50 ms`. |
| **Quick Analyze Latency** (`POST /api/analyze`, `mode=quick`) | End-to-end synchronous AST + graph + offline render duration | **p50 <= 400 ms**<br>**p95 <= 1,500 ms** | Bounded by `ANON_MAX_PASTE_BYTES` (50 KB) / `MAX_PASTE_BYTES` (200 KB). |
| **Advance Step Latency** (`POST /api/jobs/{id}/advance`) | Single time-boxed batch duration | **p50 <= 12 s**<br>**p95 <= 42 s** | Hard-capped by `ADVANCE_BUDGET_SECONDS=40` inside Vercel `maxDuration=60s`. |
| **Advance Success Rate** | Proportion of `POST /api/jobs/{id}/advance` calls that complete without `5xx` and advance or finalize the job | **>= 99.0%** | `429` and `503 OVERLOADED` with `Retry-After` are expected backpressure, not silent failures. |
| **Job Completion Rate** | Proportion of accepted `standard` jobs reaching `done` or `done_degraded` (vs `failed`) | **>= 99.5%** | Poison symbols park after `MAX_ATTEMPTS=3` with offline docs so jobs still complete. |

---

## 2. Error-Budget Burn-Rate Policy

With a **99.5% availability SLO**, the monthly error budget is **0.5%** (e.g., 500 `5xx` errors per 100,000 requests). We use multi-window, multi-burn-rate alerting to catch both sudden outages and slow leaks:

| Severity | Burn Rate | Budget Consumed | Long / Short Window | Action Required |
| :--- | :--- | :--- | :--- | :--- |
| **Page (Critical)** | **14.4x** | 2% of 30d budget | 1 hour AND 5 minutes | Immediate incident response; freeze feature deploys; execute linked runbook. |
| **Page (High)** | **6.0x** | 5% of 30d budget | 6 hours AND 30 minutes | On-call investigation within 30 min; consider `ENABLE_AI=false` or Vercel rollback. |
| **Ticket (Warning)** | **1.0x** | 10% of 30d budget | 3 days AND 6 hours | File engineering ticket; inspect `GET /api/status` and Neon/provider logs. |

### Error-Budget Governance
- **Remaining Budget > 50%:** Normal feature velocity and dependency updates.
- **Remaining Budget 20%–50%:** Prioritize reliability/latency fixes; require explicit review for schema or router changes.
- **Remaining Budget < 20% (or active 14.4x burn):** **Deploy freeze** on non-reliability changes until the root cause is mitigated and burn rate returns below `1.0x`.

---

## 3. Alert-to-Runbook Mapping

| Alert Name | Trigger Condition | Severity | Runbook |
| :--- | :--- | :--- | :--- |
| `HighErrorRate5xx` | `5xx` rate > 7.2% (14.4x burn) over 1h & 5m, or `/api/health` returns `db: "down"` | Page (Critical) | [RUNBOOK §1: DB Cold-Start / Outage](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#1-db-cold-start--neon-postgres-outage) & [§5: Vercel Rollback](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#5-vercel-deployment-rollback) |
| `DatabaseConnectTimeout` | `psycopg` pool connect failures or Neon cold-start retries failing > 5% | Page (Critical) | [RUNBOOK §1: DB Cold-Start / Outage](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#1-db-cold-start--neon-postgres-outage) |
| `LLMProviderDegraded` | `degraded_share` in `GET /api/status` > 25% over 15m, or all providers tripping circuit breakers / 429s | Ticket / Warning (Page if `5xx` spikes) | [RUNBOOK §2: LLM Provider Outage / 429s](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#2-llm-provider-outage--429-rate-limits) |
| `OverloadSheddingActive` | `503 OVERLOADED` responses (`leased > OVERLOAD_MAX_LEASED`) > 5% of `advance` calls over 10m | Page (High) | [RUNBOOK §3: Overload Shedding (503)](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#3-overload-shedding-503-overloaded) |
| `AuthFailureSpike` | `401 UNAUTHENTICATED` rate > 15% over 15m, or `audit_log` auth failure spike | Page (High) | [RUNBOOK §4: Clerk Auth Failures](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#4-clerk-auth-failures) |
| `AdvanceTimeoutNearLimit` | `POST /api/jobs/{id}/advance` p95 > 45s (approaching Vercel `60s` `maxDuration`) | Ticket (Warning) | [RUNBOOK §3: Overload Shedding (503)](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#3-overload-shedding-503-overloaded) & [§5: Vercel Rollback](file:///C:/Users/avadu/OneDrive/Desktop/wt-c/docs/RUNBOOK.md#5-vercel-deployment-rollback) |
