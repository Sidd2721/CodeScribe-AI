from __future__ import annotations

import pytest

from app import create_app
from app.config import Settings


@pytest.fixture()
def client():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    return app.test_client()


def test_health_tolerates_missing_database(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.get_json() == {
        "status": "ok",
        "db": "down",
        "ai_enabled": True,
        "auth_mode": "dev",
        "providers": {
            "gemini": "no_key",
            "groq": "no_key",
            "cerebras": "no_key",
            "openrouter": "no_key",
        },
    }


def test_unknown_route_is_problem_json(client):
    response = client.get("/api/does-not-exist", headers={"X-Request-ID": "health-test"})

    assert response.status_code == 404
    assert response.content_type == "application/problem+json"
    assert response.get_json()["code"] == "NOT_FOUND"
    assert response.get_json()["request_id"] == "health-test"
    assert response.headers["X-Request-ID"] == "health-test"


def test_production_requires_clerk():
    with pytest.raises(RuntimeError, match="AUTH_MODE=clerk"):
        Settings.from_env({"ENV": "production", "AUTH_MODE": "dev"})
