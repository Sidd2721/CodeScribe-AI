"""Security tests for XSS neutralization (AC-43) and job ownership isolation (AC-23)."""

from __future__ import annotations

from app import create_app
from app.config import Settings
from app.render.export import export_html
from app.render.mermaid import render_mermaid


def test_xss_corpus_neutralized_in_html_export_and_mermaid() -> None:
    xss_payloads = [
        "<script>alert(1)</script>",
        '<img src=x onerror="alert(1)">',
        "<svg onload=alert(1)>",
        "javascript:alert(1)",
    ]
    for payload in xss_payloads:
        html = export_html(
            {
                "overview": {"title": payload, "summary": payload, "components": []},
                "symbols": [{"id": f"a.py::{payload}", "qualified_name": payload, "signature": "def f(): pass"}],
                "docs": {f"a.py::{payload}": {"summary": payload}},
                "graph": {"nodes": [], "edges": [], "cycles": []},
            }
        )
        assert "<script>" not in html
        assert "<img" not in html
        assert "<svg" not in html

        mmd = render_mermaid(
            [{"id": "a.py::fn", "qualified_name": payload, "kind": "function", "file": "a.py", "rank": 1.0}],
            [],
            "architecture",
        )
        assert "<script>" not in mmd["mermaid"]


def test_ownership_isolation_returns_404_for_other_user() -> None:
    app = create_app(Settings())
    client = app.test_client()
    created = client.post(
        "/api/analyze",
        headers={"X-Dev-User": "user_owner"},
        json={"source": {"kind": "paste", "code": "def run():\n    return 1\n"}, "mode": "quick"},
    )
    assert created.status_code == 200
    job_id = created.get_json()["job_id"]
    other = client.get(f"/api/jobs/{job_id}", headers={"X-Dev-User": "user_attacker"})
    assert other.status_code == 404
