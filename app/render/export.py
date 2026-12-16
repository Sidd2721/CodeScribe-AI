"""Escaped deterministic export helpers."""

from __future__ import annotations

import html
import io
import json
import posixpath
import zipfile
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


def _module_markdown(path: str, symbols: list[Mapping[str, Any]], docs: Mapping[str, Any]) -> str:
    lines = [f"# Module `{path}`", ""]
    for symbol in symbols:
        name = str(symbol.get("qualified_name", symbol.get("name", "symbol")))
        lines.extend([f"## `{name}`", "", f"- Kind: `{symbol.get('kind', 'symbol')}`", f"- Lines: `{symbol.get('start_line', 1)}-{symbol.get('end_line', 1)}`", ""])
        doc = docs.get(str(symbol.get("id")), {}) or {}
        lines.extend([str(doc.get("summary", "No generated summary.")), ""])
    return "\n".join(lines)


def export_bundle(value: Mapping[str, Any], *, html_mode: bool = False) -> bytes:
    """Create a deterministic downloadable documentation bundle.

    The archive contains only escaped/generated text and JSON; source code is
    deliberately not copied into the export.
    """
    symbols = [item for item in value.get("symbols", []) if isinstance(item, Mapping)]
    docs = value.get("docs", {}) if isinstance(value.get("docs", {}), Mapping) else {}
    by_file: dict[str, list[Mapping[str, Any]]] = {}
    for symbol in symbols:
        by_file.setdefault(str(symbol.get("file", "unknown.py")), []).append(symbol)
    readme = export_markdown(value)
    api_lines = ["# API reference", ""]
    for symbol in symbols:
        if symbol.get("kind") in {"function", "method", "class"}:
            api_lines.extend([f"- `{symbol.get('id', '')}` — {symbol.get('signature') or symbol.get('kind', '')}"])
    files: dict[str, str] = {"README.md": readme, "api-reference.md": "\n".join(api_lines) + "\n", "result.json": export_json(value)}
    for path, entries in sorted(by_file.items()):
        safe = posixpath.normpath(path).lstrip("/").replace("..", "_")
        files[f"modules/{safe}.md"] = _module_markdown(path, entries, docs)
    for diagram in value.get("diagrams", []) if isinstance(value.get("diagrams", []), list) else []:
        if isinstance(diagram, Mapping) and diagram.get("type") and diagram.get("mermaid"):
            files[f"diagrams/{diagram['type']}.mmd"] = str(diagram["mermaid"])
    if html_mode:
        files["index.html"] = export_html(value)
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name in sorted(files):
            info = zipfile.ZipInfo(name)
            info.date_time = (1980, 1, 1, 0, 0, 0)
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, files[name].encode("utf-8", "replace"))
    return output.getvalue()
