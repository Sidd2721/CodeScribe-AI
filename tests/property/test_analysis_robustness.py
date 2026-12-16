from __future__ import annotations

from hypothesis import given, settings, strategies as st

from app.analysis import analyze_files
from app.pipeline.cache import cache_key


@settings(max_examples=40, deadline=None)
@given(st.binary(min_size=0, max_size=800))
def test_random_bytes_are_file_isolated(random_bytes: bytes) -> None:
    result = analyze_files({"random.py": random_bytes})
    assert result is not None
    assert isinstance(result.file_errors, list)


@settings(max_examples=30, deadline=None)
@given(st.lists(st.sampled_from(["x = 1", "def f(a):\n    return a", "if True:\n    pass", "class C: pass", "# comment"]), min_size=0, max_size=20))
def test_generated_python_never_raises(lines: list[str]) -> None:
    result = analyze_files({"generated.py": ("\n".join(lines) + "\n").encode()})
    assert isinstance(result.symbols, list)


def test_pathological_inputs_are_isolated() -> None:
    values = [b"\x00", b"def f(:\n", b"\xff\xfe\xfd", ("x = 1\n" * 10000).encode(), ("(" * 5000 + "1" + ")" * 5000).encode()]
    for index, value in enumerate(values):
        result = analyze_files({f"pathological{index}.py": value})
        assert result is not None


def test_cache_key_is_stable_and_dependency_order_is_normalized() -> None:
    assert cache_key("source", ["b", "a"], "1") == cache_key("source", ["a", "b"], "1")
    assert cache_key("source", ["a"], "1") != cache_key("changed", ["a"], "1")
