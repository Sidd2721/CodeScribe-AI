from __future__ import annotations

import json
from pathlib import Path

from jsonschema import Draft202012Validator

from app import create_app


ROOT = Path(__file__).parents[2]


def schema(name: str) -> dict:
    return json.loads((ROOT / "docs" / "schemas" / f"{name}.json").read_text(encoding="utf-8"))


def validate(name: str, value: dict) -> None:
    Draft202012Validator(schema(name)).validate(value)


def test_quick_mode_contract_and_read_routes():
    app = create_app()
    app.config.update(TESTING=True)
    client = app.test_client()
    response = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def main(value: int) -> int:\n    return value\n"}, "mode": "quick"})
    assert response.status_code == 200
    payload = response.get_json()
    validate("quick_response", payload)
    job_id = payload["job_id"]

    for name, url in (
        ("tree", f"/api/jobs/{job_id}/tree"),
        ("graph", f"/api/jobs/{job_id}/graph"),
        ("diagram", f"/api/jobs/{job_id}/diagram?type=architecture"),
        ("insights", f"/api/jobs/{job_id}/insights"),
        ("overview", f"/api/jobs/{job_id}/overview"),
    ):
        result = client.get(url)
        assert result.status_code == 200, (name, result.get_data(as_text=True))
        validate(name, result.get_json())

    assert client.get(f"/api/jobs/{job_id}/export?format=json").status_code == 200
    assert client.get(f"/api/jobs/{job_id}/export?format=md").status_code == 200


def test_quick_mode_rejects_empty_input_with_problem_json():
    app = create_app()
    app.config.update(TESTING=True)
    response = app.test_client().post("/api/analyze", json={"source": {"kind": "paste", "code": ""}, "mode": "quick"})
    assert response.status_code == 400
    assert response.content_type == "application/problem+json"
    assert response.get_json()["code"] == "EMPTY_INPUT"
