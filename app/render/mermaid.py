"""Escaped Mermaid diagrams generated from deterministic graph facts."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any


def _escape(value: Any) -> str:
    text = str(value).replace("\\", "\\\\").replace('"', "'").replace("<", "&lt;").replace(">", "&gt;")
    return text.replace("\n", " ")


def render_mermaid(
    symbols: Iterable[Mapping[str, Any]],
    edges: Iterable[Mapping[str, Any]],
    diagram_type: str = "architecture",
    root: str | None = None,
    depth: int = 3,
) -> dict[str, Any]:
    """Render a bounded diagram and return its node map for UI navigation."""

    allowed = {"architecture", "callflow", "class"}
    if diagram_type not in allowed:
        raise ValueError("unsupported diagram type")
    symbol_list = list(symbols)
    ids = {str(symbol.get("id")): symbol for symbol in symbol_list if symbol.get("id")}
    edge_list = [dict(edge) for edge in edges if edge.get("source") in ids and edge.get("target") in ids]
    if root and root in ids:
        selected = {root}
        for _ in range(max(0, depth)):
            selected.update(edge["target"] for edge in edge_list if edge["source"] in selected)
        edge_list = [edge for edge in edge_list if edge["source"] in selected and edge["target"] in selected]
        ids = {key: value for key, value in ids.items() if key in selected}
    node_map: dict[str, str] = {}
    lines = ["flowchart TD"]
    for index, identifier in enumerate(sorted(ids)):
        node = f"n{index + 1}"
        node_map[node] = identifier
        label = ids[identifier].get("qualified_name", ids[identifier].get("name", identifier))
        shape = f'{node}["{_escape(label)}"]'
        if diagram_type == "class" and ids[identifier].get("kind") == "class":
            shape = f'{node}["class {_escape(label)}"]'
        lines.append(f"    {shape}")
    reverse_map = {identifier: node for node, identifier in node_map.items()}
    for edge in edge_list:
        source, target = reverse_map.get(edge["source"]), reverse_map.get(edge["target"])
        if source and target:
            lines.append(f"    {source} -->|{_escape(edge.get('type', 'depends'))}| {target}")
    return {"type": diagram_type, "mermaid": "\n".join(lines), "truncated": False, "hidden_nodes": 0, "node_map": node_map}
