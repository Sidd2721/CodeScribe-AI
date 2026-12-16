# ADR-005: Deterministic AST-Fact Verifier and Grounding Score

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
LLMs frequently hallucinate non-existent helper functions, misstate parameter names or defaults, or invent call relationships—especially on small or ambiguous Python snippets. Users cannot rely on AI-generated technical documentation unless accuracy is measured and ungrounded claims are caught automatically.

## Decision
Every AI-generated `doc` JSON object is evaluated by a **deterministic AST-fact verifier** (pure Python, no LLM-as-a-judge) before acceptance:
- **Checks performed:**
  1. Documented parameters match the AST-extracted real parameters.
  2. Every backticked identifier exists in the symbol table, local scope names, or a standard-library allowlist.
  3. Claimed callers/callees exist as edges in the extracted call graph.
  4. Return and `raises` claims are consistent with AST facts.
- **Grounding Score & Badges:** Produces `grounding.score` (0.0–1.0), `grounding.issues`, and `grounding.badge`:
  - `green`: `score >= 0.85`
  - `amber`: `0.60 <= score < 0.85`
  - `red`: `score < 0.60`
- **Repair & Fallback:** Scores below `0.60` trigger one regeneration attempt with the verifier's `issues` listed in the prompt. If it still fails or contains an invented identifier, it is marked `red` or replaced with the deterministic offline doc.

## Alternatives Considered
1. **LLM-as-a-judge verification:** Doubles token cost and latency, and is itself non-deterministic and prone to agreeing with hallucinations.
2. **Schema-only validation:** Catches malformed JSON but allows fluent, factually wrong parameter names and fabricated symbols to pass silently.

## Consequences
- **Positive:** Fast, zero-cost, 100% deterministic verification; enforces `AC-06` (invented identifiers never receive a `green` badge); provides transparent quality signals (`green`/`amber`/`red`) in the UI.
- **Negative:** Strict backticked-identifier checking can occasionally flag valid prose references to external concepts if they are wrapped in backticks and absent from the stdlib allowlist.
