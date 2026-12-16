"""In-process smoke check mirroring scripts/smoke.sh for sandboxed environments."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api.index import app


def main() -> int:
    client = app.test_client()

    assert client.get("/").status_code == 200
    assert client.get("/api/health").get_json()["status"] == "ok"
    assert "auth_mode" in client.get("/api/config").get_json()

    err = client.post("/api/analyze", json={"source": {"kind": "paste", "code": ""}, "mode": "quick"})
    assert err.status_code == 400
    assert err.get_json()["code"] == "EMPTY_INPUT"

    code = 'def greet(name: str) -> str:\n    """Greet."""\n    return name\n'
    res = client.post("/api/analyze", json={"source": {"kind": "paste", "code": code}, "mode": "quick"})
    assert res.status_code == 200
    job_id = res.get_json()["job_id"]

    assert "root" in client.get(f"/api/jobs/{job_id}/tree").get_json()
    sym = client.get(f"/api/jobs/{job_id}/symbols/pasted.py::greet")
    assert sym.status_code == 200 and sym.get_json()["qualified_name"] == "greet"
    assert "nodes" in client.get(f"/api/jobs/{job_id}/graph").get_json()
    assert "mermaid" in client.get(f"/api/jobs/{job_id}/diagram?type=architecture").get_json()
    assert "coverage" in client.get(f"/api/jobs/{job_id}/insights").get_json()
    assert "summary" in client.get(f"/api/jobs/{job_id}/overview").get_json()
    assert client.get(f"/api/jobs/{job_id}/export?format=json").status_code == 200
    assert client.get(f"/api/jobs/{job_id}/export?format=md").status_code == 200
    assert client.get(f"/api/jobs/{job_id}/export?format=html").status_code == 200

    print(f"SMOKE_LOCAL PASSED (job_id={job_id})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
