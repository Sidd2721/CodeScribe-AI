from __future__ import annotations

from app import create_app
from app.config import Settings


def _app():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    return app


def test_user_ownership_pagination_and_erase_my_data():
    client = _app().test_client()
    headers_a = {"X-Dev-User": "user_a"}
    headers_b = {"X-Dev-User": "user_b"}
    for value in ("one", "two"):
        response = client.post("/api/analyze", headers=headers_a, json={"source": {"kind": "paste", "code": f"def main():\n    return '{value}'\n"}, "mode": "standard"})
        assert response.status_code == 202
    response = client.post("/api/analyze", headers=headers_b, json={"source": {"kind": "paste", "code": "def main(): pass\n"}, "mode": "standard"})
    assert response.status_code == 202

    listing = client.get("/api/jobs?limit=1", headers=headers_a)
    assert listing.status_code == 200
    assert len(listing.get_json()["items"]) == 1
    assert listing.get_json()["next_cursor"] == "1"
    other_listing = client.get("/api/jobs", headers=headers_b).get_json()
    assert len(other_listing["items"]) == 1

    job_id = listing.get_json()["items"][0]["job_id"]
    assert client.get(f"/api/jobs/{job_id}", headers=headers_b).status_code == 404
    exported = client.get("/api/me/export", headers=headers_a)
    assert exported.status_code == 200
    assert len(exported.get_json()["jobs"]) == 2
    assert client.delete("/api/me/data", headers=headers_a).status_code == 204
    assert client.get("/api/me/export", headers=headers_a).get_json()["jobs"] == []


def test_anonymous_policy_and_standard_quota():
    client = _app().test_client()
    code = "def main():\n    return 1\n"
    assert client.post("/api/analyze", json={"source": {"kind": "paste", "code": code}, "mode": "quick"}).status_code == 200
    assert client.post("/api/analyze", json={"source": {"kind": "paste", "code": code}, "mode": "standard"}).status_code == 401
