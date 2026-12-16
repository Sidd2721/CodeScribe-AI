from __future__ import annotations

from app.llm.prompts import PROMPT_VERSION, build_prompt, empty_doc, parse_doc_output


def test_prompt_contains_json_facts_and_untrusted_delimiter_without_secret():
    prompt = build_prompt({"file": "x.py", "parameters": [{"name": "value"}]}, "token='AIza" + "A" * 24)
    assert PROMPT_VERSION in {"1.0"}
    assert "FACTS_JSON" in prompt and "CODESCRIBE_UNTRUSTED_" in prompt
    assert "AIza" not in prompt


def test_invalid_json_is_repaired_once_then_falls_back():
    calls = []

    def repair(value):
        calls.append(value)
        return '{"summary":"ok","description":"ok","parameters":[],"returns":null,"raises":[],"side_effects":[],"notes":[],"example":null,"interpretation_notes":[]}'

    value, meta = parse_doc_output("not json", repair=repair)
    assert value["summary"] == "ok" and meta["repaired"] is True and len(calls) == 1
    value, meta = parse_doc_output("still invalid", repair=lambda _: "no")
    assert value == empty_doc() and meta["fallback"] is True
