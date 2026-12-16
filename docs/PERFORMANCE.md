# Performance, Load Testing, and Profiling Evidence

CodeScribe keeps read endpoints bounded. The in-memory store is used in unit
tests and the local load-test harness; the SQL shape below is the production
Neon query plan target.

## Query Budget Targets

| Operation | Budget | Query shape |
|---|---:|---|
| tree / graph / overview / insights | 2 store reads | one job result read, deterministic projection in Python |
| symbol detail | 2 store reads | one job result read, indexed symbol lookup in the result |
| advance | 3 writes per symbol | lease/claim, one result update, one audit/metric event |
| history | 1 query | `jobs(owner_user_id, created_at DESC)` with `LIMIT` and cursor |

Production verification commands:

```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT result FROM jobs
WHERE owner_user_id = $1 ORDER BY created_at DESC LIMIT 20;
EXPLAIN (ANALYZE, BUFFERS) SELECT id, status, level FROM symbols
WHERE job_id = $1 AND status = 'pending' ORDER BY level LIMIT 20;
EXPLAIN (ANALYZE, BUFFERS) SELECT provider, tokens, cost_usd FROM llm_calls
WHERE ts >= now() - interval '24 hours';
```

The migration creates indexes for each predicate and ordering column. The
query-budget test (`tests/integration/test_query_budget.py`) uses a counting
store to guard against accidental N+1 reads in the Flask route layer.

---

## k6 Open-Model Load Test (`loadtest/k6_load.js`)

Executed with `grafana/k6 v2.4.0` against local threaded Flask instances
(`CODESCRIBE_FAKE_LLM=1`; port `5077` healthy, port `5078` injected with
`CODESCRIBE_FAKE_MODE=rate_limit` for `cold_write_failure`):

- **Scenarios**:
  - `ramp_reads` (`ramping-arrival-rate`: 4 -> 25 req/s over 25s): `/api/health`, `/api/config`, `/api/jobs/{id}/insights`
  - `steady_reads` (`constant-arrival-rate`: 20 req/s for 15s): cached read endpoints (`/tree` with `If-None-Match` ETag 304, `/overview`, `/diagram?type=architecture`)
  - `spike_writes` (`constant-arrival-rate`: 10 req/s for 10s): cold quick-mode `POST /api/analyze`
  - `cold_write_failure` (`constant-arrival-rate`: 4 req/s for 10s): standard-mode `POST /api/analyze` -> `202` + `POST /api/jobs/{id}/advance` under injected provider `429` (`done_degraded`, 0% 5xx)
- **Measured Results** (with per-IP rate-limiter / anon-quota cap raised in harness to measure server throughput without single-source IP throttling):
  - **Total HTTP requests**: `2,157` (`39.52 req/s`), `799` iterations (`14.64 iter/s`)
  - **Checks passed**: `2,155 / 2,155` (`100.00%`)
  - **Error rate (`http_req_failed`)**: `0.00%` (`0 / 2,157`)
  - **Latency**: `min=1.98ms`, `avg=6.53ms`, **`p50=4.03ms`**, `p90=9.60ms`, **`p95=13.95ms`**, **`p99=31.90ms`**, `max=1.68s`
- **Default Production Limiter Behavior** (unrelaxed baseline run):
  - Under default `ANON_DAILY_QUICK_JOBS=20`, a single IP hitting `spike_writes` succeeds for the first 20 anonymous quick jobs and is cleanly gated with `429` thereafter while all `steady_reads` and `cold_write_failure` standard jobs remain `100%` passing (`3.75%` total 429 rate).
- **Capacity Statement & Bottleneck**:
  - Single-process Python/Flask AST parsing (`ast.parse` + NetworkX graph construction) is CPU-bound on cold writes (`max=1.68s` tail latency under concurrent `spike_writes`), whereas cached read endpoints (`ETag`/`304`, `/tree`, `/overview`) sustain 20+ req/s with sub-15ms p95. At higher concurrency, the primary bottleneck is synchronous CPU-bound AST analysis in the request handler and single-writer DB updates during `advance`.

---

## cProfile Profiling Pass & Measured Optimizations

Profiled `analyze_files` + `render_overview` on a synthetic 400-module / 2,000-symbol / 800-call / 400-import workload (`cProfile` sorted by `cumtime`), and validated end-to-end against `bench/run.py`:

1. **Eliminated O(N^2) linear symbol scans in `app/analysis/engine.py`**:
   - **Finding**: `analyze_files` rebuilt `{item["id"] for item in result.symbols}` on every import statement and ran `next((item["kind"] for item in result.symbols if item["id"] == target), None)` inside every `ast.Call` (`0.320s` in `<genexpr>` on 2,000 symbols; `55.8s` total on `pytest`'s 7,819 symbols).
   - **Fix**: Pre-indexed `symbol_kinds = {item["id"]: item["kind"] for item in result.symbols}` once in `O(N)` before the edge pass.
2. **Eliminated O(M * N) scan in `app/render/offline.py`**:
   - **Finding**: `render_overview` scanned all `N` symbols per module `M` (`1,135ms` in `cProfile` on 400 modules / 2,000 symbols).
   - **Fix**: Single-pass `by_file` grouping in `O(N)`.

| Workload | Before | After | Speedup |
|---|---:|---:|---:|
| 400-module synthetic `analyze_files` | `1020.40 ms` | `545.93 ms` | **1.87x** (`-46.5%`) |
| 400-module synthetic `render_overview` | `86.53 ms` | `1.08 ms` | **80.1x** (`-98.8%`) |
| 400-module combined (`analyze_files` + `render_overview`) | `1106.93 ms` | `547.01 ms` | **2.02x** (`-50.6%`) |
| Real GitHub `pytest` (`a403109`, 669 files, 7,819 symbols) `raw_ms` | `55,778.13 ms` | `18,228.05 ms` | **3.06x** (`-67.3%`) |
| Real GitHub `flask` (`49943b5`, 236 files, 1,702 symbols) `raw_ms` | `6,112.10 ms` | `3,494.34 ms` | **1.75x** (`-42.8%`) |
