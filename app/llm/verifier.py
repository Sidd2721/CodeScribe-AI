"""Deterministic grounding checks for generated documentation."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any


_BACKTICKED = re.compile(r"`([A-Za-z_][A-Za-z0-9_.]*)`")
_STDLIB = {"str", "int", "float", "bool", "list", "dict", "set", "tuple", "None", "ValueError", "Exception"}


@dataclass(frozen=True, slots=True)
class VerificationResult:
    score: float
    badge: str
    issues: list[dict[str, str]]

    def to_dict(self) -> dict[str, Any]:
        return {"score": self.score, "badge": self.badge, "issues": self.issues}


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return " ".join(_text(item) for item in value)
    if isinstance(value, dict):
        return " ".join(_text(item) for item in value.values())
    return str(value)


def verify_doc(doc: dict[str, Any], facts: dict[str, Any], *, known_identifiers: set[str] | None = None, edges: list[dict[str, Any]] | None = None) -> VerificationResult:
    known = set(known_identifiers or set())
    known.update(str(item.get("name")) for item in facts.get("parameters", []) if item.get("name"))
    known.update(str(item) for item in facts.get("local_names", []))
    known.update(_STDLIB)
    issues: list[dict[str, str]] = []
    body = _text(doc)
    for identifier in _BACKTICKED.findall(body):
        if identifier.split(".", 1)[0] not in known and identifier not in known:
            issues.append({"kind": "invented_identifier", "message": identifier})
    actual_params = {str(item.get("name")) for item in facts.get("parameters", [])}
    documented_params = {str(item.get("name")) for item in doc.get("parameters", []) if isinstance(item, dict) and item.get("name")}
    if documented_params != actual_params:
        issues.append({"kind": "wrong_parameters", "message": "documented parameters do not match source parameters"})
    if facts.get("returns_annotation") and doc.get("returns") and isinstance(doc["returns"], dict):
        rendered = _text(doc["returns"])
        if str(facts["returns_annotation"]) not in rendered:
            issues.append({"kind": "wrong_return", "message": "documented return annotation conflicts with source facts"})
    actual_raises = set(str(item) for item in facts.get("raises", []))
    documented_raises = set(_text(item.get("type")) for item in doc.get("raises", []) if isinstance(item, dict))
    if documented_raises and not documented_raises.issubset(actual_raises):
        issues.append({"kind": "wrong_raises", "message": "documentation claims an unsupported raised exception"})
    if edges:
        edge_names = {str(edge.get("target")) for edge in edges}
        claimed = set(_BACKTICKED.findall(_text(doc.get("description"))))
        if any(name not in edge_names and name not in known for name in claimed):
            issues.append({"kind": "wrong_edge", "message": "documentation claims an unsupported dependency"})
    score = max(0.0, 1.0 - (0.35 * sum(issue["kind"] == "invented_identifier" for issue in issues)) - (0.25 * sum(issue["kind"] == "wrong_parameters" for issue in issues)) - (0.15 * (len(issues) - sum(issue["kind"] in {"invented_identifier", "wrong_parameters"} for issue in issues))))
    badge = "green" if score >= 0.85 else "amber" if score >= 0.60 else "red"
    return VerificationResult(round(score, 4), badge, issues)


def verify_or_offline(doc: dict[str, Any], facts: dict[str, Any]) -> tuple[dict[str, Any], VerificationResult]:
    result = verify_doc(doc, facts)
    if any(issue["kind"] == "invented_identifier" for issue in result.issues):
        from app.llm.prompts import empty_doc

        fallback = empty_doc("invented identifier replaced with offline documentation")
        return fallback, verify_doc(fallback, facts)
    return doc, result
