"""Validate public/mock/*.json fixtures against docs/schemas/*.json."""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema

ROOT = Path(__file__).resolve().parent.parent
MOCK_DIR = ROOT / "public" / "mock"
SCHEMA_DIR = ROOT / "docs" / "schemas"


def validate_one(mock_data: object, schema_name: str, label: str) -> None:
    schema = json.loads((SCHEMA_DIR / schema_name).read_text(encoding="utf-8"))
    jsonschema.validate(instance=mock_data, schema=schema)
    print(f"OK: {label} -> {schema_name}")


def main() -> int:
    for mock_file, schema_file in (
        ("analyze.json", "quick_response.json"),
        ("tree.json", "tree.json"),
        ("graph.json", "graph.json"),
        ("insights.json", "insights.json"),
        ("overview.json", "overview.json"),
    ):
        data = json.loads((MOCK_DIR / mock_file).read_text(encoding="utf-8"))
        validate_one(data, schema_file, f"public/mock/{mock_file}")

    diagrams = json.loads((MOCK_DIR / "diagram.json").read_text(encoding="utf-8"))
    for kind, item in diagrams.items():
        validate_one(item, "diagram.json", f"public/mock/diagram.json[{kind}]")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
