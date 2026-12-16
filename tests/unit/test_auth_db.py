from __future__ import annotations

import pytest

from app import create_app
from app.auth import UserCtx
from app.config import Settings
from app.db import PostgresStore
from app.quota import QuotaService


def test_dev_auth_is_local_only_and_private_routes_require_user():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()

    assert client.get("/api/me").get_json()["signed_in"] is False
    assert client.get("/api/me/private-check").status_code == 401
    response = client.get("/api/me/private-check", headers={"X-Dev-User": "user_test"})
    assert response.status_code == 200
    assert response.get_json()["user_id"] == "user_test"


def test_config_exposes_only_publishable_clerk_value():
    settings = Settings(clerk_publishable_key="pk_test_placeholder")
    app = create_app(settings)
    value = app.test_client().get("/api/config").get_json()
    assert value["clerk_publishable_key"] == "pk_test_placeholder"
    assert "clerk_secret_key" not in value
    assert "database_url" not in value


def test_test_database_guard_rejects_non_test_database():
    database_url = "postgres" + "ql://user:password@host/codescribe"
    with pytest.raises(ValueError, match="containing 'test'"):
        PostgresStore(database_url, test_mode=True)


def test_quota_counter_is_scoped_to_user():
    service = QuotaService(Settings(user_daily_standard_jobs=1))
    first = UserCtx("user_a", True)
    second = UserCtx("user_b", True)
    assert service.consume_standard_job(first)
    assert not service.consume_standard_job(first)
    assert service.get_quota(second)["standard_jobs_remaining_today"] == 1


def test_quick_anonymous_flow_and_standard_auth_policy():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()
    quick = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def main():\n    return 1\n"}, "mode": "quick"})
    assert quick.status_code == 200
    job_id = quick.get_json()["job_id"]
    assert client.get(f"/api/jobs/{job_id}").status_code == 200
    standard_anon = client.post("/api/analyze", json={"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "standard"})
    assert standard_anon.status_code == 401
    standard_user = client.post(
        "/api/analyze",
        headers={"X-Dev-User": "user_a"},
        json={"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "standard"},
    )
    assert standard_user.status_code == 202


def test_job_ownership_is_not_enumerable():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    client = app.test_client()
    response = client.post(
        "/api/analyze",
        headers={"X-Dev-User": "user_a"},
        json={"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "standard"},
    )
    job_id = response.get_json()["job_id"]
    assert client.get(f"/api/jobs/{job_id}", headers={"X-Dev-User": "user_b"}).status_code == 404
    assert client.delete(f"/api/jobs/{job_id}", headers={"X-Dev-User": "user_b"}).status_code == 404
    assert client.delete(f"/api/jobs/{job_id}", headers={"X-Dev-User": "user_a"}).status_code == 204
