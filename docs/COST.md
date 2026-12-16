# Cost accounting

The product records one `llm_calls` row per provider attempt with provider,
model, latency, token count, outcome, cache-hit flag, and an estimated USD
cost. The estimate is deliberately conservative and is not a billing
statement; live provider prices can change.

| Run | Provider | Tokens observed | Estimated cost | Evidence |
|---|---|---:|---:|---|
| local fake-provider status integration | fake | 0 billed | $0.000000 | `pytest tests/integration/test_status.py -q` |
| offline quick mode | offline | 0 billed | $0.000000 | `pytest tests/contract/test_quick_contract.py -q` |

Live-provider measurements are intentionally not fabricated. To collect one,
enable `LIVE_LLM_TESTS=1` with a small `DAILY_BUDGETS` value, run the status
integration flow, and retain only aggregate token/cost values in this file.
