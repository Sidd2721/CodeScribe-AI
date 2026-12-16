from __future__ import annotations

import os
import uuid

import pytest

from app.db import PostgresStore


def _database_url() -> str:
    value = os.environ.get("TEST_DATABASE_URL")
    if not value:
        pytest.skip("TEST_DATABASE_URL is required for the Postgres integration acceptance")
    return value


def test_normalized_job_lifecycle_against_test_database() -> None:
    store = PostgresStore(_database_url(), test_mode=True)
    store.migrate()
    job_id = str(uuid.uuid4())
    first_id = "b06.py::first"
    second_id = "b06.py::second"
    job = {
        "job_id": job_id,
        "owner_user_id": "b06-integration",
        "client_hash": "b06-integration-client",
        "source": {"kind": "paste", "label": "b06.py"},
        "mode": "standard",
        "status": "planned",
        "stage": "generate",
        "analysis": {
            "symbols": [
                {
                    "id": first_id,
                    "kind": "function",
                    "qualified_name": "first",
                    "file": "b06.py",
                    "start_line": 1,
                    "end_line": 2,
                    "facts": {"parameters": []},
                    "source_hash": "first-hash",
                },
                {
                    "id": second_id,
                    "kind": "function",
                    "qualified_name": "second",
                    "file": "b06.py",
                    "start_line": 4,
                    "end_line": 5,
                    "facts": {"parameters": []},
                    "source_hash": "second-hash",
                },
            ],
            "edges": [
                {"source": second_id, "target": first_id, "type": "calls", "confidence": "resolved"}
            ],
        },
        "graph": {"levels": {first_id: 0, second_id: 1}, "pagerank": {first_id: 0.5, second_id: 0.5}},
        "pipeline": {first_id: {"status": "pending"}, second_id: {"status": "pending"}},
        "progress_done": 0,
    }

    try:
        store.save_job(job)
        assert store.get_job(job_id)["job_id"] == job_id  # type: ignore[index]

        first_claim = store.claim_next_symbol(job_id, lease_seconds=60)
        assert first_claim == {"id": first_id, "attempts": 1}
        assert store.active_leases() == 1
        store.update_symbol(job_id, first_id, status="done", doc={"summary": "first"})
        assert store.active_leases() == 0

        second_claim = store.claim_next_symbol(job_id, lease_seconds=60)
        assert second_claim == {"id": second_id, "attempts": 1}
        store.update_symbol(job_id, second_id, status="done", doc={"summary": "second"})

        rows = store.run(
            lambda connection: connection.execute(
                "SELECT count(*), count(*) FILTER (WHERE status = 'done') FROM symbols WHERE job_id = %s",
                (job_id,),
            ).fetchone()
        )
        assert rows == (2, 2)
        edge_count = store.run(
            lambda connection: connection.execute("SELECT count(*) FROM edges WHERE job_id = %s", (job_id,)).fetchone()[0]
        )
        assert edge_count == 1
    finally:
        store.delete_job(job_id)
        remaining = store.run(
            lambda connection: connection.execute("SELECT count(*) FROM jobs WHERE id = %s", (job_id,)).fetchone()[0]
        )
        assert remaining == 0
        store.close()
