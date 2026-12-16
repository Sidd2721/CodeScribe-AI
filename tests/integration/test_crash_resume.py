from __future__ import annotations

import pytest

from app.llm.fake import FakeProvider
from app.llm.router import Router
from app.pipeline.executor import PipelineExecutor


def _job() -> dict:
    symbols = [
        {"id": f"x{i}", "kind": "function", "source_hash": f"x{i}", "facts": {}, "params": [], "qualified_name": f"x{i}", "file": "x.py"}
        for i in range(3)
    ]
    return {"job_id": "crash-job", "analysis": {"symbols": symbols, "edges": []}, "graph": {"levels": {item["id"]: 0 for item in symbols}}, "docs": {}}


def test_crash_after_one_symbol_resumes_without_duplicate_provider_calls() -> None:
    provider = FakeProvider("ok")
    executor = PipelineExecutor(router=Router([provider], max_retries=0), fault_inject="crash_after_n_symbols")
    job = _job()
    with pytest.raises(RuntimeError, match="FAULT_INJECT"):
        executor.advance(job, budget_seconds=1)
    assert job.get("progress_done") == 1
    assert provider.calls == 1

    executor.fault_inject = None
    result = executor.advance(job, budget_seconds=1)
    assert result["done"] is True
    assert result["progress"] == {"done": 3, "total": 3}
    assert provider.calls == 3
    assert all(job["pipeline"][key]["status"] == "done" for key in ("x0", "x1", "x2"))


def test_provider_429_parks_symbols_as_degraded_offline_docs() -> None:
    job = _job()
    executor = PipelineExecutor(router=Router([FakeProvider("ok")], max_retries=0), fault_inject="provider_429")
    result = executor.advance(job, budget_seconds=1, max_attempts=1)
    assert result["done"] is True
    assert result["status"] == "done_degraded"
    assert result["degraded_count"] == 3
