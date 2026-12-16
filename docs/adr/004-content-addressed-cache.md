# ADR-004: Content-Addressed `doc_cache`

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
LLM calls are the primary source of latency, cost, and rate-limit pressure. Re-analyzing an unchanged repository, or re-running after modifying a single leaf function, should not regenerate documentation for unaffected symbols. Additionally, concurrent jobs analyzing the same open-source library should share cached results without duplicating provider calls.

## Decision
Store generated symbol documentation in a **content-addressed `doc_cache` table** keyed by:
```text
cache_key = sha256(symbol_src_hash, sorted_dependency_doc_hashes, PROMPT_VERSION)
```
- The LLM provider name is **never** part of `cache_key`, allowing cache reuse across provider failovers.
- Concurrent workers computing the same `cache_key` use single-flight semantics (`INSERT ... ON CONFLICT DO NOTHING`) to avoid duplicate storage/work.
- Changing a single function changes its `src_hash` and the `cache_key` of its dependents in higher topological levels, leaving unrelated symbols as cache hits.

## Alternatives Considered
1. **Job-scoped caching or caching by `(repo_url, commit_sha)`:** Fails to reuse documentation across pastes, zip uploads, or minor edits where 95% of symbols are unchanged.
2. **Including `provider` and `model` in the cache key:** Fragments the cache and forces redundant LLM calls whenever the router fails over from Gemini to Groq.

## Consequences
- **Positive:** Zero provider calls on identical re-runs (AC-09); minimal incremental regeneration on single-function edits; automatic cross-provider cache sharing; auditability via `tokens`, `cost_usd`, and `grounding_score` stored per cache entry.
- **Negative:** Bump of `PROMPT_VERSION` invalidates the entire cache; `doc_cache` grows over time and requires periodic retention/LRU pruning if storage approaches Neon plan limits.
