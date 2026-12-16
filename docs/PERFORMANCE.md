# Performance and query budget notes

CodeScribe keeps read endpoints bounded. The in-memory store is used in unit
tests; the SQL shape below is the production Neon query plan target.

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
query-budget test uses a counting store to guard against accidental N+1 reads
in the Flask route layer; a live Neon run should repeat the SQL above with the
deployment's `DATABASE_URL_UNPOOLED` connection.
