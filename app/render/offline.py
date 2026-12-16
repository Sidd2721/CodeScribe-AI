"""Deterministic documentation derived only from analysis facts."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any


def _symbol_doc(symbol: Mapping[str, Any]) -> dict[str, Any]:
    name = str(symbol.get("qualified_name", symbol.get("name", "symbol")))
    kind = str(symbol.get("kind", "symbol"))
    params = list(symbol.get("params", []))
    facts = symbol.get("facts", {}) or {}
    return {
        "summary": f"{kind.title()} {name}.",
        "description": f"Offline documentation generated from the {kind} facts for {name}.",
        "parameters": [
            {
                "name": item.get("name", ""),
                "type": item.get("annotation"),
                "description": "Declared parameter.",
            }
            for item in params
        ],
        "returns": {"type": symbol.get("returns_annotation")} if symbol.get("returns_annotation") else None,
        "raises": [{"type": value, "description": "Raised by the analyzed source."} for value in facts.get("raises", [])],
        "side_effects": [],
        "notes": ["Generated without an AI provider."],
        "example": None,
        "interpretation_notes": ["This description is limited to deterministic source facts."],
    }


def document_symbols(symbols: Iterable[Mapping[str, Any]]) -> dict[str, dict[str, Any]]:
    return {str(symbol["id"]): _symbol_doc(symbol) for symbol in symbols if symbol.get("id")}


def render_tree(symbols: Iterable[Mapping[str, Any]]) -> dict[str, Any]:
    by_file: dict[str, list[Mapping[str, Any]]] = {}
    for symbol in symbols:
        by_file.setdefault(str(symbol.get("file", "")), []).append(symbol)
    children: list[dict[str, Any]] = []
    for path in sorted(by_file):
        file_children = [
            {
                "id": symbol["id"],
                "kind": symbol.get("kind", "symbol"),
                "name": symbol.get("name", symbol.get("qualified_name", "")),
                "qualified_name": symbol.get("qualified_name", ""),
                "path": path,
                "doc_status": "ready",
                "children": [],
            }
            for symbol in sorted(by_file[path], key=lambda item: str(item.get("qualified_name", "")))
            if symbol.get("kind") != "module"
        ]
        children.append({"id": f"file:{path}", "kind": "module", "name": path, "path": path, "doc_status": "ready", "children": file_children})
    return {"root": {"id": "root", "kind": "project", "name": "Project", "doc_status": "ready", "children": children}}


def render_overview(symbols: Iterable[Mapping[str, Any]], title: str = "CodeScribe project") -> dict[str, Any]:
    items = list(symbols)
    by_file: dict[str, list[Any]] = {}
    reading_order: list[Any] = []
    for symbol in items:
        file_path = symbol.get("file")
        if file_path:
            by_file.setdefault(str(file_path), []).append(symbol.get("id"))
        if symbol.get("is_entry_point"):
            reading_order.append(symbol.get("id"))
    components = [{"name": path, "description": f"Python module {path}.", "symbols": by_file[path]} for path in sorted(by_file)]
    return {
        "title": title,
        "summary": f"Offline overview of {len(by_file)} Python module(s) and {len(items)} symbol(s).",
        "components": components,
        "reading_order": reading_order,
        "labels": {"inferred_sections": ["Modules", "Symbols"]},
    }
