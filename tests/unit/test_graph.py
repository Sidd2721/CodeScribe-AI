from __future__ import annotations

import networkx as nx

from app.analysis.graph import analyze_graph, build_graph, condense_graph, dependency_levels


def test_levels_put_dependencies_first_and_report_cycles():
    graph = build_graph(
        [
            {"source": "app", "target": "service", "type": "calls", "confidence": "resolved"},
            {"source": "service", "target": "repository", "type": "calls", "confidence": "resolved"},
            {"source": "repository", "target": "service", "type": "calls", "confidence": "resolved"},
        ]
    )
    levels = dependency_levels(graph)
    assert levels["service"] == levels["repository"]
    assert levels["app"] > levels["service"]
    assert analyze_graph(graph.edges(data=True), [])["cycles"] == [["repository", "service"]]


def test_condensation_is_acyclic():
    graph = nx.DiGraph([("a", "b"), ("b", "a"), ("b", "c")])
    condensed, members = condense_graph(graph)
    assert nx.is_directed_acyclic_graph(condensed)
    assert sorted(members.values()) == [["a", "b"], ["c"]]


def test_graph_metrics_and_coverage_are_json_ready():
    edges = [{"source": "main", "target": "helper", "type": "calls", "confidence": "resolved"}]
    symbols = [
        {"id": "main", "existing_docstring": "entry", "is_entry_point": True},
        {"id": "helper", "existing_docstring": None, "is_entry_point": False},
    ]
    result = analyze_graph(edges, symbols)
    assert result["nodes"][0]["id"] in {"main", "helper"}
    assert result["docstring_coverage"] == {"documented": 1, "total": 2, "coverage": 0.5}
    assert result["dead_code_candidates"] == []
