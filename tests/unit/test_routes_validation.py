"""Regression tests for route input validation, headers, rate limits, and provenance."""

from __future__ import annotations

import io
import json
import time
import zipfile

import httpx

from app import create_app
from app.config import Settings
from app.ingest.github import ingest_github_url
from app.ratelimit import TokenBucketLimiter


def test_malformed_json_and_query_params_return_400_problem_json() -> None:
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()

    for payload in (
        ["not", "an", "object"],
        {"source": "paste", "mode": "quick"},
        {"source": {"kind": "paste", "code": "x = 1"}, "mode": "quick", "options": "bad"},
        {"source": {"kind": 123, "code": "x = 1"}, "mode": "quick"},
        {"source": {"kind": "paste", "code": "x = 1"}, "mode": 42},
    ):
        resp = client.post("/api/analyze", json=payload)
        assert resp.status_code == 400
        assert resp.content_type == "application/problem+json"
        assert resp.get_json()["code"] == "UNSUPPORTED_SOURCE"

    ok = client.post(
        "/api/analyze",
        json={"source": {"kind": "paste", "code": "def f():\n    return 1\n"}, "mode": "quick"},
    )
    assert ok.status_code == 200
    job_id = ok.get_json()["job_id"]

    bad_depth = client.get(f"/api/jobs/{job_id}/diagram?depth=notanint")
    assert bad_depth.status_code == 400
    assert bad_depth.get_json()["code"] == "UNSUPPORTED_SOURCE"

    bad_type = client.get(f"/api/jobs/{job_id}/diagram?type=unknown")
    assert bad_type.status_code == 400
    assert bad_type.get_json()["code"] == "UNSUPPORTED_SOURCE"

    bad_limit = client.get("/api/jobs?limit=abc", headers={"X-Dev-User": "u1"})
    assert bad_limit.status_code == 400
    assert bad_limit.get_json()["code"] == "UNSUPPORTED_SOURCE"


def test_rate_limit_retry_after_uses_wall_clock_not_monotonic() -> None:
    app = create_app(Settings())
    app.config.update(TESTING=True)
    app.extensions["rate_limiter"] = TokenBucketLimiter(capacity=1, refill_per_second=1.0)
    client = app.test_client()

    first = client.get("/api/status")
    assert first.status_code == 200
    blocked = client.get("/api/status")
    assert blocked.status_code == 429
    body = blocked.get_json()
    assert 1 <= body["retry_after_seconds"] <= 5
    assert 1 <= int(blocked.headers["Retry-After"]) <= 5


def test_failed_validation_does_not_poison_idempotency_key() -> None:
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()
    headers = {"Idempotency-Key": "err-key"}
    payload = {"source": {"kind": "paste", "code": ""}, "mode": "quick"}

    first = client.post("/api/analyze", json=payload, headers=headers)
    t0 = time.monotonic()
    second = client.post("/api/analyze", json=payload, headers=headers)
    elapsed = time.monotonic() - t0
    assert first.status_code == 400
    assert second.status_code == 400
    assert elapsed < 0.5


def test_secrets_redacted_warning_and_security_headers() -> None:
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.headers.get("X-Content-Type-Options") == "nosniff"
    assert health.headers.get("X-Frame-Options") == "DENY"
    assert "frame-ancestors 'none'" in (health.headers.get("Content-Security-Policy") or "")

    gh_token = "ghp_" + "TestToken0123456789abcdefghij1234"
    resp = client.post(
        "/api/analyze",
        json={"source": {"kind": "paste", "code": f'AUTH = "Bearer {gh_token}"\ndef f():\n    return 1\n'}, "mode": "quick"},
    )
    assert resp.status_code == 200
    body = resp.get_json()
    assert {"code": "SECRETS_REDACTED", "count": 1} in body["warnings"]
    assert gh_token not in json.dumps(body)


def test_standard_mode_persists_ai_provenance_and_cache_hit() -> None:
    app = create_app(Settings(fake_llm=True))
    app.config.update(TESTING=True)
    client = app.test_client()

    headers = {"X-Dev-User": "prov-user"}
    code = "def greet(name: str) -> str:\n    return name\n"
    r1 = client.post("/api/analyze", headers=headers, json={"source": {"kind": "paste", "code": code}, "mode": "standard"})
    assert r1.status_code == 202
    job1 = r1.get_json()["job_id"]
    adv1 = client.post(f"/api/jobs/{job1}/advance", headers=headers)
    assert adv1.status_code == 200 and adv1.get_json()["done"] is True
    sym1 = client.get(f"/api/jobs/{job1}/symbols/pasted.py::greet", headers=headers).get_json()
    assert sym1["doc_tier"] == "ai"
    assert sym1["provenance"]["provider"] == "fake"
    assert sym1["provenance"]["cache_hit"] is False

    r2 = client.post("/api/analyze", headers=headers, json={"source": {"kind": "paste", "code": code}, "mode": "standard"})
    job2 = r2.get_json()["job_id"]
    client.post(f"/api/jobs/{job2}/advance", headers=headers)
    sym2 = client.get(f"/api/jobs/{job2}/symbols/pasted.py::greet", headers=headers).get_json()
    assert sym2["provenance"]["cache_hit"] is True


def test_github_ref_argument_and_include_tests_filtering() -> None:
    settings = Settings(github_base_override="https://fixture.test", max_repo_bytes=10_000)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("repo-v1/app.py", b"def run():\n    return 1\n")
        zf.writestr("repo-v1/tests/test_app.py", b"def test_run():\n    assert True\n")

    seen_paths: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen_paths.append(req.url.path)
        return httpx.Response(200, content=buf.getvalue())

    ingested = ingest_github_url(
        "https://github.com/acme/demo",
        settings,
        ref="v1.0",
        client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    assert seen_paths == ["/acme/demo/zip/v1.0"]
    assert ingested.ref == "v1.0"

    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()
    zip_resp = client.post(
        "/api/analyze",
        headers={"X-Dev-User": "zip-user"},
        data={"mode": "quick", "include_tests": "false", "file": (io.BytesIO(buf.getvalue()), "demo.zip")},
        content_type="multipart/form-data",
    )
    assert zip_resp.status_code == 200
    assert zip_resp.get_json()["stats"]["files"] == 1
