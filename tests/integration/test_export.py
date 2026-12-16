from __future__ import annotations

import io
import json
import zipfile

from app import create_app
from app.config import Settings


def _client():
    app = create_app(Settings())
    app.config.update(TESTING=True)
    return app.test_client()


def test_exports_provide_json_and_documentation_bundles():
    client = _client()
    response = client.post(
        "/api/analyze",
        json={
            "source": {"kind": "paste", "code": 'def greet():\n    """<script>alert(1)</script>"""\n    return "hi"\n'},
            "mode": "quick",
        },
    )
    assert response.status_code == 200
    job_id = response.get_json()["job_id"]

    json_export = client.get(f"/api/jobs/{job_id}/export?format=json")
    assert json_export.status_code == 200
    assert json.loads(json_export.data)["overview"]

    markdown_export = client.get(f"/api/jobs/{job_id}/export?format=md")
    assert markdown_export.status_code == 200
    assert markdown_export.mimetype == "application/zip"
    with zipfile.ZipFile(io.BytesIO(markdown_export.data)) as archive:
        names = set(archive.namelist())
        assert "README.md" in names
        assert "api-reference.md" in names
        assert "diagrams/architecture.mmd" in names
        assert any(name.startswith("modules/") for name in names)

    html_export = client.get(f"/api/jobs/{job_id}/export?format=html")
    assert html_export.status_code == 200
    with zipfile.ZipFile(io.BytesIO(html_export.data)) as archive:
        index = archive.read("index.html").decode("utf-8")
        assert "<script>alert(1)</script>" not in index
        assert "&lt;script&gt;alert(1)&lt;/script&gt;" in index
