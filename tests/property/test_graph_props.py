from __future__ import annotations

import networkx as nx
from hypothesis import given, strategies as st

from app.analysis.graph import condense_graph, dependency_levels


@st.composite
def dag_edges(draw):
    size = draw(st.integers(min_value=1, max_value=8))
    pairs = [(left, right) for left in range(size) for right in range(left + 1, size)]
    chosen = draw(st.sets(st.sampled_from(pairs), max_size=len(pairs))) if pairs else set()
    return size, chosen


@given(dag_edges())
def test_dependency_levels_respect_dag_order(data):
    size, edges = data
    graph = nx.DiGraph()
    graph.add_nodes_from(range(size))
    graph.add_edges_from(edges)
    levels = dependency_levels(graph)
    for source, target in edges:
        assert levels[target] < levels[source]


@given(st.integers(min_value=1, max_value=8))
def test_condensation_is_acyclic_for_random_cycles(size):
    graph = nx.DiGraph()
    graph.add_nodes_from(range(size))
    if size > 1:
        graph.add_edges_from((index, (index + 1) % size) for index in range(size))
    condensed, _ = condense_graph(graph)
    assert nx.is_directed_acyclic_graph(condensed)
