"""Validate public/mock/*.json files against docs/schemas/*.json."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

MOCK_TO_SCHEMA = {
    "diagram_architecture.json": "diagram.json",
    "diagram_callflow.json": "diagram.json",
    "diagram_class.json": "diagram.json",
    "graph.json": "graph.json",
    "insights.json": "insights.json",
    "overview.json": "overview.json",
    "tree.json": "tree.json",
}


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    mock_dir = root / "public" / "mock"
    schema_dir = root / "docs" / "schemas"

    if not mock_dir.is_dir():
        print(f"ERROR: mock directory not found: {mock_dir}", file=sys.stderr)
        return 1

    mock_files = sorted(mock_dir.glob("*.json"))
    if not mock_files:
        print(f"ERROR: no mock JSON files found in {mock_dir}", file=sys.stderr)
        return 1

    failures = 0
    for mock_path in mock_files:
        try:
            data = json.loads(mock_path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"FAIL {mock_path.name}: invalid JSON ({exc})")
            failures += 1
            continue

        schema_name = MOCK_TO_SCHEMA.get(mock_path.name)
        if schema_name is None and (schema_dir / mock_path.name).is_file():
            schema_name = mock_path.name

        if schema_name is None:
            print(f"OK   {mock_path.name} (valid JSON, no schema mapping)")
            continue

        schema_path = schema_dir / schema_name
        if not schema_path.is_file():
            print(f"FAIL {mock_path.name}: missing schema {schema_path}")
            failures += 1
            continue

        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        validator = Draft202012Validator(schema)
        errors = sorted(validator.iter_errors(data), key=lambda e: list(e.path))
        if errors:
            first = errors[0]
            loc = ".".join(str(p) for p in first.path) or "<root>"
            print(f"FAIL {mock_path.name} ({schema_name}): {loc}: {first.message}")
            failures += 1
        else:
            print(f"OK   {mock_path.name} ({schema_name})")

    if failures:
        print(f"\nMock validation failed: {failures} file(s) had errors.", file=sys.stderr)
        return 1
    print(f"\nAll {len(mock_files)} mock file(s) validated successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
