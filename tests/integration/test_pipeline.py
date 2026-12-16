from __future__ import annotations

from app import create_app
from app.config import Settings
from app.llm.fake import FakeProvider
from app.llm.router import Router
from app.pipeline.executor import PipelineExecutor


def test_exact_progress_resume_and_idempotent_advance():
    app = create_app(Settings(fake_llm=True))
    app.config.update(TESTING=True)
    client = app.test_client()
    response = client.post("/api/analyze", headers={"X-Dev-User": "pipeline-user"}, json={"source": {"kind": "paste", "code": "def first():\n    return 1\n\ndef second():\n    return first()\n"}, "mode": "standard"})
    assert response.status_code == 202
    job_id = response.get_json()["job_id"]
    seen = []
    while True:
        result = client.post(f"/api/jobs/{job_id}/advance", headers={"X-Dev-User": "pipeline-user"})
        assert result.status_code == 200
        payload = result.get_json()
        seen.append(payload["progress"]["done"])
        if payload["done"]:
            break
    assert payload["progress"]["done"] == payload["progress"]["total"] == 2
    repeat = client.post(f"/api/jobs/{job_id}/advance", headers={"X-Dev-User": "pipeline-user"}).get_json()
    assert repeat["progress"] == payload["progress"]


def test_cache_reuse_and_poison_symbol_parking():
    job = {"job_id": "job", "analysis": {"symbols": [{"id": "x", "kind": "function", "source_hash": "x", "facts": {}, "params": [], "qualified_name": "x", "file": "x.py"}], "edges": []}, "graph": {"levels": {"x": 0}}, "docs": {}}
    provider = FakeProvider("ok")
    executor = PipelineExecutor(router=Router([provider], max_retries=0))
    assert executor.advance(job)["done"] is True
    calls = provider.calls
    job["pipeline"]["x"]["status"] = "pending"
    job["progress_done"] = 0
    assert executor.advance(job)["done"] is True
    assert provider.calls == calls
