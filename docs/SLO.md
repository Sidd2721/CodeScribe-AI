# Service Level Objectives (SLOs)

## Targets
| SLI | Target (30d) | Error Budget (30d) | Measurement |
|---|---|---|---|
| **API Availability** (`GET /api/health`, `/api/jobs/*` non-5xx) | 99.5% | 0.5% (~3.6h) | `/api/status` `error_rate` + Vercel function logs |
| **Quick-mode Latency** (`POST /api/analyze` quick, p95) | < 1,500 ms | 5% of requests | `/api/status` `latency_ms.p95` |
| **Read Endpoint Latency** (`tree`, `symbol`, `graph`, p95) | < 400 ms | 5% of requests | `/api/status` + k6 benchmark |
| **Advance Progress Success** (`POST /api/jobs/{id}/advance` non-5xx) | 99.0% | 1.0% | `llm_calls` + job completion ratio |
| **Grounding Quality** (AI docs with `score >= 0.60`) | >= 95.0% | 5.0% | Verifier scores & `degraded_share` |

## Burn-Rate Thinking
- **Fast burn (14.4x over 1h, >2% budget consumed)**: Page / immediate investigation (e.g., Neon DB unreachable or auth misconfiguration causing 5xx/401 spikes).
- **Slow burn (3x over 6h)**: Create defect / tune provider routing or circuit-breaker thresholds.

## Alert-to-Runbook Mapping
| Alert | Threshold | Runbook Section |
|---|---|---|
| `DB_DOWN` | `/api/health` `db != "ok"` for >2m | `docs/RUNBOOK.md#1-neon-database-unreachable` |
| `HIGH_DEGRADED_SHARE` | `degraded_share > 0.25` over 15m | `docs/RUNBOOK.md#2-llm-provider-outage--quota-exhaustion` |
| `OVERLOAD_503` | `503 OVERLOADED` rate > 1% | `docs/RUNBOOK.md#3-worker-overload-503` |
| `AUTH_SPIKE_401` | `401 UNAUTHENTICATED` > 10% on `/api/me` | `docs/RUNBOOK.md#4-clerk-authentication-failures` |
