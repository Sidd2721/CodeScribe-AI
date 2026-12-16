from __future__ import annotations

from app import create_app
from app.config import Settings
from app.db import InMemoryStore


class CountingStore(InMemoryStore):
    def __init__(self) -> None:
        super().__init__()
        self.reads = 0

    def get_job(self, job_id: str):
        self.reads += 1
        return super().get_job(job_id)


def test_read_endpoints_stay_within_query_budget() -> None:
    app = create_app(Settings())
    app.config.update(TESTING=True)
    store = CountingStore()
    app.extensions["codescribe_store"] = store
    client = app.test_client()
    created = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def run():\n    return 1\n"}, "mode": "quick"})
    job_id = created.get_json()["job_id"]
    store.reads = 0
    assert client.get(f"/api/jobs/{job_id}/tree").status_code == 200
    assert client.get(f"/api/jobs/{job_id}/graph").status_code == 200
    assert client.get(f"/api/jobs/{job_id}/overview").status_code == 200
    assert store.reads <= 3
