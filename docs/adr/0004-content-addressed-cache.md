# ADR-0004: Content-Addressed Documentation Cache

## Context
Re-analyzing unchanged symbols or repositories wastes LLM tokens and latency.

## Decision
Key `doc_cache` by `sha256(symbol_source_hash, sorted_dependency_doc_hashes, prompt_version)`, excluding the provider name from the key.

## Alternatives Considered
- **File-path + mtime cache**: Invalidates on branch switches or formatting-only edits elsewhere.

## Consequences
- Zero provider calls on identical re-runs; changing one function regenerates only that function and its dependents.
