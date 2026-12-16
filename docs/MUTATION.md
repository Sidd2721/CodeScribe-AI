# Mutation testing

The configured command (`make mutation` / `pyproject.toml` `[tool.mutmut]`) is:

```text
mutmut run
```

Target scope (`B-21` / `AC-71`): `app/analysis/*.py` and `app/llm/verifier.py`,
tested against `tests/unit/test_analysis.py`, `tests/unit/test_graph.py`,
`tests/unit/test_verifier.py`, `tests/unit/test_prompts.py`,
`tests/unit/test_mutation_kills.py`, `tests/property/`, `tests/eval/`, and
`tests/contract/`.

## Measured Linux Results (`mutmut==3.8.0`)

Executed in a Linux `python:3.11-slim` container (since `mutmut` requires
Unix/WSL `os.fork` and `resource` and cannot run natively on Windows):

- **Total mutants**: `1,666` (`1,190` killed, `471` survived, `5` no tests)
- **Overall mutation score**: **`71.4%`** (`1190 / 1666`, exceeding the `70%` target)
- **Covered mutation score**: **`71.6%`** (`1190 / 1661`)

| Module | Killed | Survived | No tests | Total | Score |
|---|---:|---:|---:|---:|---:|
| `app/analysis/engine.py` | 725 | 303 | 5 | 1,033 | `70.2%` |
| `app/analysis/graph.py` | 237 | 118 | 0 | 355 | `66.8%` |
| `app/analysis/models.py` | 14 | 0 | 0 | 14 | `100.0%` |
| `app/llm/verifier.py` | 214 | 50 | 0 | 264 | `81.1%` |
| **Total** | **1,190** | **471** | **5** | **1,666** | **`71.4%`** |

Adding `tests/unit/test_mutation_kills.py` raised the overall score from `67.2%`
(`1,119 / 1,666`) to **`71.4%` (`1,190 / 1,666`)**.
