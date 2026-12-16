from __future__ import annotations

from app.analysis import analyze_files


def by_name(result, name):
    return next(symbol for symbol in result.symbols if symbol["qualified_name"] == name)


def test_extracts_symbols_params_docs_and_complexity():
    result = analyze_files(
        {
            "app.py": """\nCONST = 3\n\nclass Worker:\n    def run(self, value: int, *, enabled=True) -> str:\n        \"\"\"Run the worker.\"\"\"\n        if enabled and value:\n            return str(value)\n        raise ValueError('bad')\n\nasync def fetch(url: str):\n    return url\n"""
        }
    )
    worker = by_name(result, "Worker")
    run = by_name(result, "Worker.run")
    fetch = by_name(result, "fetch")
    assert {worker["kind"], run["kind"], fetch["kind"]} == {"class", "method", "function"}
    assert [param["name"] for param in run["params"]] == ["self", "value", "enabled"]
    assert run["existing_docstring"] == "Run the worker."
    assert run["facts"]["complexity"] >= 3
    assert fetch["facts"]["is_async"] is True
    assert by_name(result, "CONST")["kind"] == "constant"


def test_resolves_relative_and_absolute_imports():
    result = analyze_files(
        {
            "pkg/__init__.py": "from .util import helper\n",
            "pkg/util.py": "def helper():\n    return 1\n",
            "main.py": "from pkg.util import helper\n\ndef run():\n    return helper()\n",
        }
    )
    imports = [edge for edge in result.edges if edge["type"] == "imports"]
    calls = [edge for edge in result.edges if edge["type"] == "calls"]
    assert any(edge["target"] == "pkg/util.py::module" and edge["confidence"] == "resolved" for edge in imports)
    assert any(edge["source"] == "main.py::run" and edge["target"] == "pkg/util.py::helper" for edge in calls)


def test_labels_dynamic_calls_and_external_imports():
    result = analyze_files({"main.py": "import json\ndef run(value):\n    return value.missing() + json.dumps(value)\n"})
    assert any(edge["type"] == "imports" and edge["confidence"] == "external" for edge in result.edges)
    assert any(edge["type"] == "calls" and edge["confidence"] in {"unresolved", "external"} for edge in result.edges)


def test_inheritance_and_instantiation_edges():
    result = analyze_files({"main.py": "class Base: pass\nclass Child(Base): pass\ndef run():\n    return Child()\n"})
    assert {edge["type"] for edge in result.edges} >= {"inherits", "instantiates"}
    assert all(edge["confidence"] == "resolved" for edge in result.edges)


def test_file_isolation_preserves_good_file():
    result = analyze_files({"bad.py": "def broken(:\n", "good.py": "def okay(value):\n    return value\n"})
    assert result.file_errors[0]["code"] == "SYNTAX_ERROR"
    assert any(symbol["id"] == "good.py::okay" for symbol in result.symbols)


def test_null_bytes_and_non_python_files_are_not_executed():
    result = analyze_files({"bad.py": b"x=1\x00", "README.md": "not python"})
    assert result.file_errors[0]["code"] == "INVALID_SOURCE"
    assert result.files[-1]["python"] is False


def test_result_supports_mapping_access():
    result = analyze_files({"main.py": "def main(): pass\n"})
    assert result["symbols"] == result.symbols
    assert result.get("missing", "fallback") == "fallback"
