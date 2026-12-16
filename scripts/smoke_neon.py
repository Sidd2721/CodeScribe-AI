"""Run a disposable standard-mode end-to-end smoke test against Neon.

The caller supplies DATABASE_URL through the process environment.  The script
never prints connection strings or other environment values.
"""

from __future__ import annotations

from app import create_app


def main() -> None:
    app = create_app()
    app.config.update(TESTING=True)
    client = app.test_client()
    headers = {"X-Dev-User": "neon-standard-smoke"}
    response = client.post(
        "/api/analyze",
        headers=headers,
        json={
            "source": {
                "kind": "paste",
                "code": "def first():\n    return 1\n\ndef second():\n    return first()\n",
            },
            "mode": "standard",
        },
    )
    assert response.status_code == 202, response.get_data(as_text=True)
    job_id = response.get_json()["job_id"]

    payload = None
    for _ in range(10):
        advanced = client.post(f"/api/jobs/{job_id}/advance", headers=headers)
        assert advanced.status_code == 200, advanced.get_data(as_text=True)
        payload = advanced.get_json()
        if payload["done"]:
            break
    assert payload is not None and payload["done"] is True
    assert payload["progress"]["done"] == payload["progress"]["total"]
    assert client.get(f"/api/jobs/{job_id}", headers=headers).status_code == 200

    store = app.extensions["codescribe_store"]
    counts = store.run(
        lambda connection: connection.execute(
            """
            SELECT
                (SELECT count(*) FROM symbols WHERE job_id = %s),
                (SELECT count(*) FROM edges WHERE job_id = %s),
                (SELECT count(*) FROM symbols
                 WHERE job_id = %s AND status = 'done')
            """,
            (job_id, job_id, job_id),
        ).fetchone()
    )
    assert counts[0] >= 2 and counts[2] >= 2, counts
    assert client.delete(f"/api/jobs/{job_id}", headers=headers).status_code == 204
    print("neon-standard-smoke ok", counts[0], counts[1], counts[2])


if __name__ == "__main__":
    main()
