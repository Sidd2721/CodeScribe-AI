from __future__ import annotations

from app.llm.verifier import verify_doc, verify_or_offline


def doc(**overrides):
    value = {"summary": "ok", "description": "Uses `value`.", "parameters": [{"name": "value", "type": "int", "description": "input"}], "returns": {"type": "int"}, "raises": [], "side_effects": [], "notes": [], "example": None, "interpretation_notes": []}
    value.update(overrides)
    return value


def test_grounded_doc_is_green():
    result = verify_doc(doc(), {"parameters": [{"name": "value"}], "local_names": ["value"], "returns_annotation": "int"})
    assert result.badge == "green" and result.score >= 0.85


def test_invented_identifier_lowers_score_and_falls_back():
    generated, result = verify_or_offline(doc(description="Mentions `missing_name`."), {"parameters": [], "local_names": []})
    assert result.badge == "green"
    assert "missing_name" not in generated["description"]


def test_wrong_parameters_are_not_green():
    result = verify_doc(doc(parameters=[{"name": "other"}]), {"parameters": [{"name": "value"}]})
    assert result.badge in {"amber", "red"}


def test_badges_follow_thresholds():
    result = verify_doc(doc(description="`a` `b` `c`"), {"parameters": [{"name": "value"}], "local_names": []})
    assert result.badge == "red"
