from __future__ import annotations

from types import SimpleNamespace

from app import create_app
from app.config import Settings


def test_status_reports_jobs_provider_usage_and_cost_estimate():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()
    created = client.post(
        "/api/analyze",
        json={"source": {"kind": "paste", "code": "def main():\n    return 1\n"}, "mode": "quick"},
    )
    assert created.status_code == 200

    metrics = app.extensions["codescribe_metrics"]
    metrics.record_llm_call(SimpleNamespace(provider="groq", model="test-model", tokens=1000, latency_ms=42))
    status = client.get("/api/status")
    assert status.status_code == 200
    body = status.get_json()
    assert body["window"] == "24h"
    assert body["jobs"] >= 1
    assert body["provider_mix"]["groq"] == 1
    assert body["latency_ms"]["p50"] >= 0
    assert body["cost_estimate_usd"] > 0
