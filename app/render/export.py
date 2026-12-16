"""Escaped deterministic export helpers."""

from __future__ import annotations

import html
import json
from collections.abc import Mapping
from typing import Any


def export_json(value: Mapping[str, Any]) -> str:
    return json.dumps(value, indent=2, sort_keys=True)


def export_markdown(value: Mapping[str, Any]) -> str:
    overview = value.get("overview", {})
    lines = [f"# {overview.get('title', 'CodeScribe project')}", "", str(overview.get("summary", "")), "", "## Symbols", ""]
    for symbol in value.get("symbols", []):
        lines.extend([f"### {symbol.get('qualified_name', symbol.get('name', 'symbol'))}", str(symbol.get("existing_docstring") or "No existing docstring."), ""])
    return "\n".join(lines)


def export_html(value: Mapping[str, Any]) -> str:
    return "<html><body><pre>" + html.escape(export_markdown(value)) + "</pre></body></html>"
