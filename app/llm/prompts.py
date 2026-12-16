"""Constrained prompts and one-repair output parsing."""

from __future__ import annotations

import json
from collections.abc import Callable, Mapping
from typing import Any

from app.security import scan_and_redact, wrap_untrusted_code


PROMPT_VERSION = "1.0"
DOC_FIELDS = ("summary", "description", "parameters", "returns", "raises", "side_effects", "notes", "example", "interpretation_notes")


def build_prompt(facts: Mapping[str, Any], source_excerpt: str = "") -> str:
    safe_source, _ = scan_and_redact(source_excerpt, str(facts.get("file", "source.py")))
    safe_facts = json.dumps(dict(facts), sort_keys=True, separators=(",", ":"))
    return (
        "Return exactly one JSON object with fields "
        + ", ".join(DOC_FIELDS)
        + ". Use only the supplied facts; do not invent identifiers, parameters, calls, returns, or raises.\n"
        + "FACTS_JSON="
        + safe_facts
        + "\nSOURCE_DATA="
        + wrap_untrusted_code(safe_source)
    )


def empty_doc(reason: str = "offline") -> dict[str, Any]:
    return {"summary": "Offline documentation.", "description": "Documentation was generated from deterministic source facts.", "parameters": [], "returns": None, "raises": [], "side_effects": [], "notes": [reason], "example": None, "interpretation_notes": []}


def _valid_doc(value: Any) -> bool:
    return isinstance(value, dict) and all(field in value for field in DOC_FIELDS) and isinstance(value.get("summary"), str) and isinstance(value.get("description"), str) and isinstance(value.get("parameters"), list)


def parse_doc_output(text: str, *, repair: Callable[[str], str] | None = None, fallback: Callable[[], dict[str, Any]] | None = None) -> tuple[dict[str, Any], dict[str, Any]]:
    """Parse schema output, allowing one repair attempt before offline fallback."""

    fallback_factory = fallback or empty_doc
    attempts = 0
    for candidate in (text,):
        attempts += 1
        try:
            value = json.loads(candidate)
        except (TypeError, ValueError):
            value = None
        if _valid_doc(value):
            return value, {"attempts": attempts, "repaired": False, "fallback": False}
    if repair is not None:
        attempts += 1
        try:
            value = json.loads(repair(text))
        except (TypeError, ValueError):
            value = None
        if _valid_doc(value):
            return value, {"attempts": attempts, "repaired": True, "fallback": False}
    return fallback_factory(), {"attempts": attempts, "repaired": repair is not None, "fallback": True}
