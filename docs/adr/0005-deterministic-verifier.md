# ADR-0005: Deterministic AST Verifier for LLM Outputs

## Context
LLMs can hallucinate parameter names, nonexistent identifiers, or wrong call edges.

## Decision
Score every AI-generated `doc` JSON against deterministic AST facts (`app/llm/verifier.py`), assigning `green` (>=0.85), `amber` (0.60–0.85), or `red` (<0.60) badges and falling back to offline docs when invented identifiers persist.

## Alternatives Considered
- **Unverified raw LLM prose**: Cannot detect hallucinated APIs or enforce parameter accuracy.

## Consequences
- Users see explicit grounding scores and verifier issues in the UI.
- Slightly more complex pipeline, but eliminates silent hallucinations.
