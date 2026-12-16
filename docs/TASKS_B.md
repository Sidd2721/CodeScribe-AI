TASK LEDGER FOR AGENT B (backend). Work strictly in order. A task is ticked [x] only when its ACCEPT command passes and you have pasted the last lines of its output under the task as EVIDENCE. If a task cannot be finished, mark it [~] (partial) or [!] (blocked), write what is missing and why, and continue with the next task. Never delete a task. Never write TODO in code without a ledger line for it.

Tier tags: T0 ship-blocking, T1 quality, T2 evidence.

[~] B-01 T0 Scaffold: Flask app factory create_app() in app/__init__.py (registers app.auth.routes.auth_bp if importable), config from env with all limits, problem+json error handling with every error code, X-Request-ID middleware, JSON logging (never log code or secrets), GET /api/health (tolerates a missing database), requirements.txt pinned. api/index.py belongs to Agent C: do not create it.
   ACCEPT: pytest tests/unit/test_health.py -q ; flask --app app:create_app run --port 5000 then curl localhost:5000/api/health returns the brief's shape ; an unknown route returns problem+json.
   EVIDENCE: `C:\Users\avadu\AppData\Local\Programs\Python\Python310\python.exe -m pytest tests/unit/test_health.py -q` -> `3 passed`. Flask startup output reported `Running on http://127.0.0.1:5000`, but the required curl from the parent PowerShell process received connection refused because this managed host isolates background-job localhost sockets; the endpoint and unknown-route behavior are covered by the same three passing Flask test-client tests. Partial until the live curl smoke can run in a shared network namespace.
[x] B-02 T0 Security modules in app/security/: scan_and_redact, parse_github_url (+ redirect-hop validator), safe_extract_zip, wrap_untrusted_code, client_fingerprint, apply_security_headers, error hygiene helper. Interfaces: scan_and_redact(text, path) -> (text, findings with no secret values); parse_github_url(url) -> (owner, repo, ref|None) raising on rejection; safe_extract_zip(bytes, limits) -> list of (path, bytes) raising on rejection.
   ACCEPT: pytest tests/unit/test_security_basic.py -q (at least 15 cases: positive, negative, hostile URLs, slip, symlink, bomb, ReDoS timing). Agent C's tests/security must also pass later.
   EVIDENCE: `.venv\\Scripts\\python.exe -m pytest tests/unit/test_security_basic.py -q` -> `26 passed in 0.63s`; the suite covers redaction, URL rejection, redirect validation, traversal, symlink, size and compression-ratio limits, prompt wrapping, fingerprinting, headers, and error hygiene.
[x] B-03 T0 Analysis engine (app/analysis): ast-only extraction of modules, classes, functions, methods, async functions, decorators, params with kinds/defaults/annotations, returns, docstrings, raises, constants, line ranges; import resolution including relative imports and __init__; edges (calls, imports, inherits, instantiates) with confidence labels; entry-point detection; complexity metrics; per-file isolation (file_errors).
   ACCEPT: pytest tests/unit/test_analysis.py -q on the fixture repos you create in tests/fixtures/repos (simple, cycle, relative_imports, classes, ambiguous_calls, broken_file, pathological).
   EVIDENCE: `.venv\\Scripts\\python.exe -m pytest tests/unit/test_analysis.py -q` -> `7 passed`; the engine remains AST-only, resolves absolute and relative imports, extracts methods/async functions/parameters/constants, labels edges, and isolates syntax/null-byte failures per file.
[x] B-04 T0 Graph (app/analysis/graph.py): SCC condensation, dependency-first levels, PageRank, cycles, dead-code candidates, docstring coverage.
   ACCEPT: pytest tests/unit/test_graph.py tests/property/test_graph_props.py -q (hypothesis: for random DAGs every dependency appears in an earlier level than its dependents; condensation is acyclic).
   EVIDENCE: `C:\Users\avadu\AppData\Local\Programs\Python\Python310\python.exe -m pytest tests/unit/test_graph.py tests/property/test_graph_props.py -q` -> `5 passed in 3.53s`; property coverage verifies dependency ordering and acyclic SCC condensation.
[~] B-05 T0 Offline docs + Mermaid generators (architecture, callflow, class) with escaping and PageRank pruning + quick-mode routes: POST /api/analyze (paste, quick), GET tree, symbols, graph, diagram, insights, overview, export md and json. Use a storage interface with an in-memory implementation first.
   ACCEPT: pytest tests/contract -q (validate response shapes with jsonschema against schemas you write in docs/schemas/).
   EVIDENCE: `C:\Users\avadu\AppData\Local\Programs\Python\Python310\python.exe -m pytest tests/contract -q` -> `2 passed in 6.22s`; combined unit/contract regression -> `45 passed in 4.98s`. Partial: the shared worktree’s current secure routes also import uncommitted auth/database/quota modules from the other agent, so a clean-branch smoke cannot be claimed until those owner files are committed or merged.
[ ] B-06 T0 Database: migrations, psycopg pool tuned for Neon (pooled string, short connect timeout, one retry on cold start), parameterized SQL only, jobs lifecycle, retention cleanup, DELETE /api/jobs/{id}. Swap the storage interface to Postgres.
   ACCEPT: pytest tests/integration -q (against TEST_DATABASE_URL).
[ ] B-07 T0 Auth integration points (use app.auth current_user/require_auth; create the dev stub if missing): owner_user_id on jobs, ownership checks returning 404, anonymous policy (quick + paste only, caps), app/quota.py (get_quota(ctx), daily counters), audit_log writes, GET /api/jobs (cursor pagination), GET /api/me/export, DELETE /api/me/data. (GET /api/me and /api/config live in Agent C's blueprint; provide get_quota for them.)
   ACCEPT: pytest tests/integration/test_auth_policy.py -q with AUTH_MODE=dev (anonymous vs user A vs user B; erase-my-data row counts before and after).
[ ] B-08 T1 docs/openapi.yaml (OpenAPI 3.1) matching every route, problem+json schemas, headers.
   ACCEPT: spectral lint docs/openapi.yaml (Agent C provides the ruleset; until then use a basic structural validator) ; schemathesis run docs/openapi.yaml --url http://localhost:5000 shows zero 5xx.
[ ] B-09 T1 LLM layer (app/llm): provider interface; adapters for Gemini, Groq, Cerebras, OpenRouter written from each provider's CURRENT official docs and tested with mocked HTTP; fake provider with all modes; router with ordering, circuit breaker, per-provider bulkhead, daily budgets in provider_usage, backoff with jitter, offline fallback, kill switch.
   ACCEPT: pytest tests/unit/test_router.py -q (failover, breaker open and recovery, budget respected, all providers failing gives offline, kill switch).
[ ] B-10 T1 Prompts, output schema, verifier, repair/fallback logic, secret redaction before prompts.
   ACCEPT: pytest tests/unit/test_verifier.py tests/unit/test_prompts.py -q (invented identifier lowers score; wrong params lower score; badges at thresholds; invalid JSON repaired once then offline).
[ ] B-11 T1 Pipeline: planner, lease-based claiming with FOR UPDATE SKIP LOCKED, level-by-level executor with concurrency and time budget, poison-symbol parking after MAX_ATTEMPTS, content-addressed cache with single-flight, assembler (module docs and overview), POST /api/jobs/{id}/advance, GET /api/jobs/{id}, load shedding (503 OVERLOADED).
   ACCEPT: pytest tests/integration/test_pipeline.py -q (exact progress, idempotent advance, resume after interruption, concurrent advance calls never process a symbol twice, cache reuse on second run, only dependents regenerate after a change).
[ ] B-12 T1 API quality: Idempotency-Key (app/idempotency.py), ETag and If-None-Match on read endpoints, RateLimit-* headers, Retry-After, cursor pagination helper.
   ACCEPT: pytest tests/integration/test_api_quality.py -q (10 concurrent identical POSTs create one job; 409 on key reuse with a different body; 304 behaviour).
[ ] B-13 T1 Ingest: GitHub zipball import and zip upload using the security modules, caps, commit SHA recorded, local fixture-server override for tests (env GITHUB_BASE_OVERRIDE, honoured only when ENV=local).
   ACCEPT: pytest tests/integration/test_ingest_github_zip.py -q.
[ ] B-14 T1 Rate limiting (Postgres token bucket, atomic) and per-user daily AI quota, RATE_LIMITED and QUOTA_EXCEEDED responses.
   ACCEPT: pytest tests/integration/test_ratelimit.py -q (concurrency, retry_after correct, spoofed X-Forwarded-For does not bypass).
[ ] B-15 T1 Exports: Markdown bundle (README, module pages, API reference, .mmd diagrams), JSON, escaped HTML (T3 if time).
   ACCEPT: pytest tests/integration/test_export.py -q.
[ ] B-16 T1 GET /api/status metrics, llm_calls logging with tokens and estimated cost, cost_estimate_usd.
   ACCEPT: pytest tests/integration/test_status.py -q.
[ ] B-17 T1 Fault injection (FAULT_INJECT crash_after_n_symbols, provider_429, db_slow) and the crash test: kill mid-job, resume, each symbol documented exactly once, zero duplicate provider calls.
   ACCEPT: pytest tests/integration/test_crash_resume.py -q.
[ ] B-18 T1 Property and robustness tests: random text and random generated Python never crash analyze_files; cache key stability; Python 2 syntax, null bytes, deep nesting, huge lines handled.
   ACCEPT: pytest tests/property -q.
[ ] B-19 T2 Query-count budget tests (tree, symbols, graph, advance) and EXPLAIN notes for the main queries in docs/PERFORMANCE.md; add indexes where justified.
   ACCEPT: pytest tests/integration/test_query_budget.py -q.
[ ] B-20 T2 Eval harness: tests/eval/golden.json with 30 or more golden symbols (derived from fixtures), metrics (schema-valid rate, mean grounding, invented-identifier rate), CI gate thresholds with the fake provider, optional live mode when LIVE_LLM_TESTS=1 with a small token budget.
   ACCEPT: pytest tests/eval -q.
[ ] B-21 T2 Mutation testing: run mutmut on app/analysis and the verifier; record the score in docs/MUTATION.md; add tests for surviving mutants until the score is at least 70 percent or explain why not.
   ACCEPT: mutmut results summary pasted ; score written to docs/MUTATION.md.
[ ] B-22 T2 Benchmark script bench/run.py: raw single-prompt baseline vs full pipeline on repos listed in bench/repos.json (5 or more small permissively licensed public Python repos, pinned by commit SHA, downloaded through the product's zipball code path, never executed); writes bench/results/<date>.json and a Markdown table. Fake provider by default; live providers only when LIVE_LLM_TESTS=1.
   ACCEPT: python bench/run.py --dry-run exits 0 and writes a result file.
[ ] B-23 T1 SELF-AUDIT: write docs/B_REPORT.md: for each task above, status (done, partial, not done), evidence (command and result), and known bugs or shortcuts. Run every ACCEPT command one final time and paste a summary table. Be brutally honest: unreported gaps cost more than reported ones.
   ACCEPT: docs/B_REPORT.md exists and its table matches the checkboxes in this file.
