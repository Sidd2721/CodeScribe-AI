from __future__ import annotations

import json
from pathlib import Path

from app.llm.fake import FakeProvider
from app.llm.prompts import build_prompt, parse_doc_output
from app.llm.verifier import verify_doc


def test_fake_provider_eval_gate_has_thirty_golden_symbols() -> None:
    golden = json.loads((Path(__file__).with_name("golden.json")).read_text(encoding="utf-8"))
    assert len(golden) >= 30
    provider = FakeProvider("ok")
    valid = 0
    scores: list[float] = []
    invented = 0
    for facts in golden:
        output = provider.generate(build_prompt(facts, "")).text
        doc, parsed = parse_doc_output(output, fallback=lambda: {"summary": "offline"})
        if not parsed.get("fallback"):
            valid += 1
        result = verify_doc(doc, facts)
        scores.append(result.score)
        invented += sum(item["kind"] == "invented_identifier" for item in result.issues)
    assert valid / len(golden) >= 0.95
    assert sum(scores) / len(scores) >= 0.85
    assert invented / len(golden) <= 0.05
