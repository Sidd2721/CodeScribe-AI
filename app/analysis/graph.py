"""Dependency graph facts derived from AST edges."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any

import networkx as nx


@dataclass(slots=True)
class GraphResult:
    """Attribute and mapping access to the JSON-ready graph facts."""

    nodes: list[dict[str, Any]] = field(default_factory=list)
    edges: list[dict[str, Any]] = field(default_factory=list)
    cycles: list[list[str]] = field(default_factory=list)
    levels: dict[str, int] = field(default_factory=dict)
    pagerank: dict[str, float] = field(default_factory=dict)
    dead_code_candidates: list[str] = field(default_factory=list)
    docstring_coverage: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, value: Mapping[str, Any]) -> "GraphResult":
        return cls(
            nodes=list(value.get("nodes", [])),
            edges=list(value.get("edges", [])),
            cycles=list(value.get("cycles", [])),
            levels=dict(value.get("levels", {})),
            pagerank=dict(value.get("pagerank", {})),
            dead_code_candidates=list(value.get("dead_code_candidates", [])),
            docstring_coverage=dict(value.get("docstring_coverage", {})),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "nodes": self.nodes,
            "edges": self.edges,
            "cycles": self.cycles,
            "levels": self.levels,
            "pagerank": self.pagerank,
            "dead_code_candidates": self.dead_code_candidates,
            "docstring_coverage": self.docstring_coverage,
        }

    def __getitem__(self, key: str) -> Any:
        return self.to_dict()[key]


def build_graph(edges: Iterable[Mapping[str, str]], symbol_ids: Iterable[str] = ()) -> nx.DiGraph:
    """Build a directed dependency graph where ``source`` depends on ``target``."""

    graph = nx.DiGraph()
    graph.add_nodes_from(symbol_ids)
    for edge in edges:
        if isinstance(edge, tuple) and len(edge) == 3:
            edge = {"source": edge[0], "target": edge[1], **dict(edge[2])}
        source, target = edge.get("source"), edge.get("target")
        if not source or not target:
            continue
        graph.add_edge(
            source,
            target,
            type=edge.get("type", "calls"),
            confidence=edge.get("confidence", "unresolved"),
        )
    return graph


def condense_graph(graph: nx.DiGraph) -> tuple[nx.DiGraph, dict[Any, list[Any]]]:
    """Return the SCC condensation and a stable component-to-members map."""

    components = list(nx.strongly_connected_components(graph))
    components.sort(key=lambda members: min(str(item) for item in members) if members else "")
    component_names: dict[Any, list[Any]] = {}
    component_for: dict[Any, Any] = {}
    for index, members in enumerate(components):
        name = f"scc:{index}" if len(members) > 1 else next(iter(members))
        ordered = sorted(members, key=str)
        component_names[name] = ordered
        for member in members:
            component_for[member] = name
    condensed = nx.DiGraph()
    condensed.add_nodes_from(component_names)
    for source, target, data in graph.edges(data=True):
        source_component = component_for[source]
        target_component = component_for[target]
        if source_component != target_component:
            condensed.add_edge(source_component, target_component, **data)
    return condensed, component_names


def dependency_levels(graph: nx.DiGraph) -> dict[str, int]:
    """Assign dependencies lower levels than the symbols that depend on them."""

    condensed, members = condense_graph(graph)
    levels: dict[Any, int] = {}
    for level, generation in enumerate(nx.topological_generations(condensed.reverse(copy=False))):
        for component in generation:
            for member in members[component]:
                levels[member] = level
    return levels


def compute_dependency_levels(graph: nx.DiGraph) -> dict[str, int]:
    return dependency_levels(graph)


def cycle_groups(graph: nx.DiGraph) -> list[list[str]]:
    return sorted(
        [sorted(str(member) for member in component) for component in nx.strongly_connected_components(graph) if len(component) > 1 or any(graph.has_edge(member, member) for member in component)],
        key=lambda members: members[0],
    )


def pagerank(graph: nx.DiGraph) -> dict[str, float]:
    if not graph:
        return {}
    try:
        return {str(node): float(rank) for node, rank in nx.pagerank(graph, alpha=0.85).items()}
    except (ImportError, nx.NetworkXException, ZeroDivisionError):
        equal = 1.0 / graph.number_of_nodes()
        return {str(node): equal for node in graph.nodes}


def dead_code_candidates(graph: nx.DiGraph, entry_points: Iterable[str] = ()) -> list[str]:
    entry_set = set(entry_points)
    return sorted((str(node) for node in graph if graph.in_degree(node) == 0 and node not in entry_set), key=str)


def docstring_coverage(symbols: Iterable[Mapping[str, Any]]) -> dict[str, Any]:
    items = list(symbols)
    documented = sum(bool(item.get("existing_docstring")) for item in items)
    total = len(items)
    return {"documented": documented, "total": total, "coverage": documented / total if total else 1.0}


def analyze_graph(edges: Iterable[Mapping[str, str]], symbols: Iterable[Mapping[str, Any]] = ()) -> dict[str, Any]:
    """Return JSON-ready graph, level, ranking, cycle, and coverage facts."""

    symbol_list = list(symbols)
    edge_list: list[dict[str, Any]] = []
    for edge in edges:
        if isinstance(edge, tuple) and len(edge) == 3:
            edge_list.append({"source": edge[0], "target": edge[1], **dict(edge[2])})
        else:
            edge_list.append(dict(edge))
    symbol_ids = [str(symbol["id"]) for symbol in symbol_list if symbol.get("id")]
    graph = build_graph(edge_list, symbol_ids)
    levels = dependency_levels(graph)
    ranks = pagerank(graph)
    entries = [str(symbol["id"]) for symbol in symbol_list if symbol.get("is_entry_point") and symbol.get("id")]
    nodes = [
        {
            "id": str(node),
            "level": levels.get(str(node), 0),
            "rank": ranks.get(str(node), 0.0),
        }
        for node in sorted(graph.nodes, key=str)
    ]
    return {
        "nodes": nodes,
        "edges": edge_list,
        "cycles": cycle_groups(graph),
        "levels": levels,
        "pagerank": ranks,
        "dead_code_candidates": dead_code_candidates(graph, entries),
        "docstring_coverage": docstring_coverage(symbol_list),
    }


def compute_graph(result: Any) -> dict[str, Any]:
    """Accept an AnalysisResult or its mapping representation."""

    if hasattr(result, "edges") and hasattr(result, "symbols"):
        return analyze_graph(result.edges, result.symbols)
    return analyze_graph(result.get("edges", []), result.get("symbols", []))
