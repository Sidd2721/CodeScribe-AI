from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from app import create_app
from app.config import Settings


def _client():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    return app.test_client()


def test_idempotency_replay_and_conflict():
    client = _client()
    headers = {"Idempotency-Key": "same-key"}
    body = {"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "quick"}
    first = client.post("/api/analyze", json=body, headers=headers)
    replay = client.post("/api/analyze", json=body, headers=headers)
    conflict = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def other(): pass\n"}, "mode": "quick"}, headers=headers)
    assert first.status_code == replay.status_code == 200
    assert first.get_json()["job_id"] == replay.get_json()["job_id"]
    assert conflict.status_code == 409


def test_etag_304_and_rate_headers():
    client = _client()
    response = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "quick"})
    job_id = response.get_json()["job_id"]
    first = client.get(f"/api/jobs/{job_id}")
    second = client.get(f"/api/jobs/{job_id}", headers={"If-None-Match": first.headers["ETag"]})
    assert first.headers["RateLimit-Limit"]
    assert second.status_code == 304


def test_concurrent_identical_requests_share_one_job():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    body = {"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "quick"}

    def post():
        return app.test_client().post("/api/analyze", json=body, headers={"Idempotency-Key": "concurrent"}).get_json()["job_id"]

    with ThreadPoolExecutor(max_workers=10) as pool:
        values = list(pool.map(lambda _: post(), range(10)))
    assert len(set(values)) == 1


def test_forwarded_headers_do_not_change_bucket_identity():
    client = _client()
    body = {"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "quick"}
    one = client.post("/api/analyze", json=body, headers={"X-Forwarded-For": "198.51.100.9"})
    two = client.post("/api/analyze", json=body, headers={"X-Forwarded-For": "203.0.113.9"})
    assert one.headers["RateLimit-Limit"] == two.headers["RateLimit-Limit"]
