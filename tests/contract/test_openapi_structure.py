from __future__ import annotations

from pathlib import Path

import yaml


def test_openapi_is_structurally_valid():
    document = yaml.safe_load((Path(__file__).parents[2] / "docs" / "openapi.yaml").read_text(encoding="utf-8"))
    assert document["openapi"].startswith("3.1")
    assert document["info"]["title"] == "CodeScribe AI API"
    assert len(document["paths"]) >= 15
    for path, operations in document["paths"].items():
        assert path.startswith("/")
        for method, operation in operations.items():
            if method == "parameters":
                continue
            assert "responses" in operation, f"missing responses: {method} {path}"
            assert operation.get("operationId") or path.startswith("/jobs/{job_id}"), f"missing operationId: {method} {path}"
    assert "Problem" in document["components"]["schemas"]
    assert "bearerAuth" in document["components"]["securitySchemes"]
