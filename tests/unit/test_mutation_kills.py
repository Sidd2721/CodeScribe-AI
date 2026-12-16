from __future__ import annotations

import networkx as nx

from app.analysis.engine import (
    analyze_file,
    analyze_files,
    analyze_repository,
    analyze_source,
)
from app.analysis.graph import (
    GraphResult,
    analyze_graph,
    build_graph,
    compute_dependency_levels,
    compute_graph,
    cycle_groups,
    dead_code_candidates,
    docstring_coverage,
    pagerank,
)
from app.analysis.models import AnalysisResult
from app.llm.verifier import _text, verify_doc, verify_or_offline


def test_analysis_result_mapping_and_iteration() -> None:
    res = AnalysisResult(symbols=[{"id": "a"}], edges=[], file_errors=[], files=[{"path": "a.py"}])
    d = res.to_dict()
    assert set(res) == {"symbols", "edges", "file_errors", "files"}
    assert len(res) == 4
    assert res["files"] == [{"path": "a.py"}]
    assert res.get("files") == [{"path": "a.py"}]
    assert res.get("nope", "dflt") == "dflt"
    assert d["symbols"] == [{"id": "a"}]


def test_verifier_branches_and_score_thresholds() -> None:
    assert _text(None) == ""
    assert _text(42) == "42"
    assert _text(["a", {"k": "b"}]) == "a b"

    base_facts = {
        "parameters": [{"name": "x"}],
        "local_names": ["x", "helper"],
        "returns_annotation": "int",
        "raises": ["ValueError"],
    }
    base_doc = {
        "summary": "Compute `x` using `int` and `helper.run`.",
        "description": "Calls `edge_target`.",
        "parameters": [{"name": "x", "type": "int", "description": "input"}],
        "returns": {"type": "int"},
        "raises": [{"type": "ValueError", "description": "bad"}],
    }
    res_ok = verify_doc(
        base_doc,
        base_facts,
        known_identifiers={"helper", "edge_target"},
        edges=[{"source": "a", "target": "edge_target"}],
    )
    assert res_ok.score == 1.0
    assert res_ok.badge == "green"
    assert res_ok.to_dict() == {"score": 1.0, "badge": "green", "issues": []}

    # wrong_return (0.15) + wrong_raises (0.15) + wrong_edge (0.15) => 0.55 red
    bad_meta_doc = {
        "summary": "Ok",
        "description": "Calls `unknown_dep`.",
        "parameters": [{"name": "x"}],
        "returns": {"type": "str"},
        "raises": [{"type": "KeyError"}],
    }
    res_meta = verify_doc(
        bad_meta_doc,
        base_facts,
        known_identifiers={"unknown_dep"},
        edges=[{"source": "a", "target": "edge_target"}],
    )
    kinds = {issue["kind"] for issue in res_meta.issues}
    assert {"wrong_return", "wrong_raises"} <= kinds
    assert res_meta.score == 0.7
    assert res_meta.badge == "amber"

    # wrong_edge only when not in known and not in edge_names
    res_edge = verify_doc(
        {
            "summary": "Ok",
            "description": "Calls `mystery`.",
            "parameters": [{"name": "x"}],
            "returns": {"type": "int"},
            "raises": [],
        },
        base_facts,
        edges=[{"source": "a", "target": "edge_target"}],
    )
    assert {i["kind"] for i in res_edge.issues} == {"invented_identifier", "wrong_edge"}
    assert res_edge.badge == "red"

    # verify_or_offline keeps doc when no invented_identifier (even with wrong_parameters -> 0.75 amber)
    kept_doc, kept_res = verify_or_offline(
        {"summary": "Ok", "description": "No invented", "parameters": []},
        {"parameters": [{"name": "x"}], "local_names": []},
    )
    assert kept_doc["summary"] == "Ok"
    assert kept_res.badge == "amber"
    assert kept_res.score == 0.75

    # exact score clamp >= 0.0
    clamped = verify_doc(
        {"summary": "`a` `b` `c` `d` `e`", "parameters": []},
        {"parameters": [{"name": "x"}], "local_names": []},
    )
    assert clamped.score == 0.0
    assert clamped.badge == "red"


def test_graph_helpers_and_edge_cases() -> None:
    gr = GraphResult.from_dict(
        {
            "nodes": [{"id": "n1"}],
            "edges": [{"source": "n1", "target": "n2"}],
            "cycles": [],
            "levels": {"n1": 1},
            "pagerank": {"n1": 1.0},
            "dead_code_candidates": ["n1"],
            "docstring_coverage": {"documented": 0, "total": 1, "coverage": 0.0},
        }
    )
    assert gr["levels"] == {"n1": 1}
    assert gr.to_dict()["dead_code_candidates"] == ["n1"]

    empty = nx.DiGraph()
    assert pagerank(empty) == {}
    assert docstring_coverage([]) == {"documented": 0, "total": 0, "coverage": 1.0}

    g = build_graph([("a", "a", {"type": "calls"}), ("", "b", {}), ("a", "b", {"type": "calls"})], ["a", "b", "c"])
    assert cycle_groups(g) == [["a"]]
    assert dead_code_candidates(g, entry_points=["a"]) == ["c"]
    lv = compute_dependency_levels(g)
    assert lv["a"] >= lv["b"]
    pr = pagerank(g)
    assert abs(sum(pr.values()) - 1.0) < 1e-6

    ar = AnalysisResult(symbols=[{"id": "x", "existing_docstring": "doc", "is_entry_point": True}], edges=[])
    assert compute_graph(ar)["docstring_coverage"]["coverage"] == 1.0
    assert compute_graph(ar.to_dict())["nodes"][0]["id"] == "x"
    assert analyze_graph([("x", "y", {"type": "calls"})], [{"id": "x"}])["edges"][0]["target"] == "y"


def test_engine_parameters_complexity_entry_points_and_repository(tmp_path) -> None:
    src = '''"""Module doc."""
CONST_A: int = 10
CONST_B = 20
not_const = 30

@app.route("/go")
def handler(pos_only: int, /, norm: str = "a", *args: int, kw_only: bool = False, **kwargs: str) -> str:
    """Handle."""
    if pos_only > 0 and kw_only or norm:
        for i in args:
            try:
                match i:
                    case 1:
                        return str(i)
            except ValueError:
                raise RuntimeError("boom")
    return norm

def main():
    return len([1, 2])

if __name__ == "__main__":
    main()
'''
    res = analyze_files([("./pkg\\mod.py", src.encode("utf-8")), ("bad_type.py", 123)])  # type: ignore[list-item]
    assert any(err["code"] == "UNSUPPORTED_SOURCE" for err in res.file_errors)
    assert any(s["id"] == "pkg/mod.py::CONST_A" and s["kind"] == "constant" for s in res.symbols)
    assert any(s["id"] == "pkg/mod.py::CONST_B" and s["kind"] == "constant" for s in res.symbols)
    assert not any(s["name"] == "not_const" for s in res.symbols)

    mod_sym = next(s for s in res.symbols if s["id"] == "pkg/mod.py::module")
    assert mod_sym["existing_docstring"] == "Module doc."
    assert mod_sym["is_entry_point"] is True

    handler = next(s for s in res.symbols if s["qualified_name"] == "handler")
    assert handler["is_entry_point"] is True
    assert [p["kind"] for p in handler["params"]] == [
        "positional_only",
        "positional_or_keyword",
        "var_positional",
        "keyword_only",
        "var_keyword",
    ]
    assert handler["returns_annotation"] == "str"
    assert handler["facts"]["complexity"] >= 7
    assert handler["facts"]["raises"] == ["RuntimeError('boom')"]
    assert "def handler(" in (handler["signature"] or "")

    # Ambiguous multi-file call + builtin external call
    amb = analyze_files(
        {
            "a.py": "def dup():\n    return 1\n",
            "b.py": "def dup():\n    return 2\n",
            "c.py": "def caller():\n    return dup()\n",
        }
    )
    assert any(e["confidence"] == "ambiguous" for e in amb.edges)

    assert analyze_file("one.py", "def f(): pass\n").files[0]["module"] == "one"
    assert analyze_source("def g(): pass\n").files[0]["path"] == "source.py"

    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg" / "__init__.py").write_text("from .sub import work\n", encoding="utf-8")
    (tmp_path / "pkg" / "sub.py").write_text("def work():\n    return 1\n", encoding="utf-8")
    (tmp_path / "README.txt").write_text("ignore", encoding="utf-8")
    repo_res = analyze_repository(tmp_path)
    assert any(s["id"] == "pkg/sub.py::work" for s in repo_res.symbols)


def test_engine_and_graph_exact_assertions_for_mutation_coverage() -> None:
    # Exact graph levels, condensation, defaults, docstring coverage, node sorting
    g = build_graph(
        [{"source": "z", "target": "a"}, {"source": "a", "target": "m"}],
        symbol_ids=["z", "a", "m", "iso"],
    )
    assert g.edges["z", "a"]["type"] == "calls"
    assert g.edges["z", "a"]["confidence"] == "unresolved"
    lv = compute_dependency_levels(g)
    assert lv == {"m": 0, "a": 1, "z": 2, "iso": 0}
    ag = analyze_graph(
        [{"source": "z", "target": "a"}, {"source": "a", "target": "m"}],
        [
            {"id": "z", "existing_docstring": "doc", "is_entry_point": False},
            {"id": "a", "existing_docstring": "", "is_entry_point": False},
            {"id": "m", "existing_docstring": None, "is_entry_point": False},
            {"id": "iso", "existing_docstring": None, "is_entry_point": True},
        ],
    )
    assert [n["id"] for n in ag["nodes"]] == ["a", "iso", "m", "z"]
    assert ag["dead_code_candidates"] == ["z"]
    assert ag["docstring_coverage"] == {"documented": 1, "total": 4, "coverage": 0.25}

    # Exact signatures, complexity branches, relative imports level=2, class bases, entry points
    files = {
        "__init__.py": "x = 1\n",
        "pkg/__init__.py": "",
        "pkg/base.py": "class A:\n    pass\n\nclass B:\n    pass\n",
        "pkg/sub/__init__.py": "from .. import base\n",
        "pkg/sub/worker.py": '''from ..base import A, B

@task
async def async_job(x: int) -> None:
    """Async doc."""
    val = 1 if x else 0
    with open("f") as fh:
        while val > 0:
            val -= 1
    if x and val and True:
        return None
    return None

class Combo(A, B):
    def method(self):
        return A()
''',
        "pkg/__main__.py": "other = 1\nif other == '__main__':\n    pass\n",
    }
    res = analyze_files(files)
    by_id = {s["id"]: s for s in res.symbols}
    assert by_id["__init__.py::module"]["is_entry_point"] is False
    assert by_id["pkg/__main__.py::module"]["is_entry_point"] is False
    assert by_id["pkg/sub/worker.py::async_job"]["start_line"] == 4
    assert by_id["pkg/sub/worker.py::async_job"]["end_line"] == 12

    aj = by_id["pkg/sub/worker.py::async_job"]
    assert aj["signature"] == "async def async_job(x: int) -> None"
    assert aj["decorators"] == ["task"]
    assert aj["is_entry_point"] is True
    assert aj["facts"]["is_async"] is True
    assert aj["facts"]["complexity"] == 7  # 1 + IfExp + With + While + If + BoolOp(3->+2) = 7

    combo = by_id["pkg/sub/worker.py::Combo"]
    assert combo["facts"]["bases"] == ["A", "B"]
    assert combo["signature"] is None
    assert any(e["source"] == "pkg/sub/worker.py::module" and e["target"] == "pkg/base.py::module" for e in res.edges)
    assert any(e["source"] == "pkg/sub/worker.py::Combo.method" and e["type"] == "instantiates" for e in res.edges)


def test_symbol_detail_accepts_vercel_percent_encoded_symbol_id() -> None:
    from app import create_app
    from app.config import Settings

    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()
    res = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def add(x: int) -> int:\n    return x\n"}, "mode": "quick"})
    assert res.status_code == 200
    job_id = res.get_json()["job_id"]
    # Simulate Vercel rewrite passing %3A%3A literally inside symbol_id
    resp = client.get(f"/api/jobs/{job_id}/symbols/pasted.py%253A%253Aadd")
    assert resp.status_code == 200
    assert resp.get_json()["id"] == "pasted.py::add"

