# Cost Accounting, Eval Harness, and Benchmark Evidence

The product records one `llm_calls` row per provider attempt with provider,
model, latency, token count, outcome, cache-hit flag, and an estimated USD
cost (`app/metrics.py`). Estimates are conservative and not a billing statement.

## Measured Cost & Provider Accounting

| Run | Provider | Tokens observed | Estimated cost | Evidence |
|---|---|---:|---:|---|
| Local fake-provider status integration | `fake` | 0 billed | `$0.000000` | `pytest tests/integration/test_status.py -q` |
| Offline quick mode | `offline` | 0 billed | `$0.000000` | `pytest tests/contract/test_quick_contract.py -q` |
| 30-symbol eval harness (`tests/eval/golden.json`) | `fake` | 0 billed (deterministic) | `$0.000000` | `pytest tests/eval -q` (`valid_rate=1.0000`, `mean_grounding=1.0000`, `invented_rate=0.0000`) |

Live-provider measurements are intentionally not fabricated when `LIVE_LLM_TESTS`
is disabled. To collect a live measurement, configure a provider key with a small
`DAILY_BUDGETS` cap and `LIVE_LLM_TESTS=1`.

## Benchmark Results (`bench/run.py`, `bench/results/20261216-160715.json`)

Executed against the 5 pinned OSS Python repositories in `bench/repos.json`
through `ingest_github_url` -> `analyze_files` -> `analyze_graph` ->
`PipelineExecutor` (`FakeProvider("ok")`, `budget_seconds=0.5`):

| Repo | Commit | Status | Files | Symbols | Raw AST+Graph (ms) | Pipeline 0.5s Slice (ms) |
|---|---|---|---:|---:|---:|---:|
| `flask` | `49943b5` | `generating` | 236 | 1,702 | `3,494.34` | `499.56` |
| `requests` | `6e83187` | `rejected:ZipRejected` (member > 2 MB limit) | 0 | 0 | — | — |
| `pytest` | `a403109` | `generating` | 669 | 7,819 | `18,228.05` | `516.67` |
| `click` | `cf19179` | `generating` | 179 | 2,128 | `7,983.37` | `493.35` |
| `cython` | `c4f06c5` | `rejected:ZipRejected` (member > 2 MB limit) | 0 | 0 | — | — |

Note: `requests` and `cython` contain non-Python repository assets exceeding the
configured `max_file_bytes=2_000_000` benchmark guardrail and were safely rejected
by `safe_extract_zip` before extraction.
