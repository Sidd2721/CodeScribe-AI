"""End-to-end UI smoke tests for CodeScribe AI (C-11, AC-80, AC-81, AC-82)."""

from __future__ import annotations

import functools
import http.server
import json
import socketserver
import threading
import urllib.request
from collections.abc import Iterator
from pathlib import Path

import pytest

PUBLIC_DIR = Path(__file__).resolve().parents[2] / "public"


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return


@pytest.fixture(scope="module")
def static_server_url() -> Iterator[str]:
    handler = functools.partial(_QuietHandler, directory=str(PUBLIC_DIR))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{port}"
        finally:
            httpd.shutdown()


def test_static_shell_and_mock_fixtures_served(static_server_url: str) -> None:
    """Verify public/ shell assets, shell testids, and mock JSONs are served cleanly."""
    with urllib.request.urlopen(f"{static_server_url}/index.html", timeout=5) as resp:
        assert resp.status == 200
        html = resp.read().decode("utf-8")

    for testid in ("theme-toggle", "signin-button", "user-menu", "error-banner", "retry-button"):
        assert f'data-testid="{testid}"' in html

    for rel in ("css/app.css", "js/app.js", "js/api.js", "js/auth.js", "js/router.js", "js/state.js"):
        with urllib.request.urlopen(f"{static_server_url}/{rel}", timeout=5) as resp:
            assert resp.status == 200

    with urllib.request.urlopen(f"{static_server_url}/mock/config.json", timeout=5) as resp:
        assert resp.status == 200
        cfg = json.loads(resp.read().decode("utf-8"))
        assert "auth_mode" in cfg


def _require_playwright():
    try:
        from playwright.sync_api import sync_playwright  # type: ignore[import-not-found]
    except ImportError:
        pytest.skip("playwright is not installed in .venv; install playwright + chromium to run browser E2E tests")
    return sync_playwright


def _launch_chromium(p):
    try:
        return p.chromium.launch(headless=True)
    except (OSError, RuntimeError) as exc:  # pragma: no cover - browser binary missing
        pytest.skip(f"Chromium browser unavailable: {exc}")


def test_e2e_mock_happy_path_and_xss(static_server_url: str) -> None:
    """Walk Analyze -> Workspace -> Tree/Docs/Diagrams/Insights/Export + Theme + XSS check in ?mock=1."""
    sync_playwright = _require_playwright()

    with sync_playwright() as p:
        browser = _launch_chromium(p)

        page = browser.new_page(viewport={"width": 1280, "height": 800})
        xss_triggered = False

        def on_dialog(dialog) -> None:
            nonlocal xss_triggered
            xss_triggered = True
            dialog.dismiss()

        page.on("dialog", on_dialog)
        page.add_init_script("window.__xss_ran = false;")

        page.goto(f"{static_server_url}/?mock=1", wait_until="networkidle")

        # Theme toggle
        initial_theme = page.locator("html").get_attribute("data-theme")
        page.get_by_test_id("theme-toggle").click()
        toggled_theme = page.locator("html").get_attribute("data-theme")
        assert toggled_theme != initial_theme

        # Analyze tabs
        page.get_by_test_id("analyze-tab-github").click()
        assert page.get_by_test_id("analyze-input-url").is_visible()
        page.get_by_test_id("analyze-tab-zip").click()
        assert page.get_by_test_id("analyze-input-file").is_visible()
        page.get_by_test_id("analyze-tab-paste").click()

        # Mode toggle & XSS payload submission
        page.get_by_test_id("analyze-mode-quick").click()
        page.get_by_test_id("analyze-mode-standard").click()
        page.get_by_test_id("analyze-input-code").fill(
            "def greet():\n    '''<img src=x onerror=\"window.__xss_ran=true;alert(1)\">'''\n    return 'ok'\n"
        )
        page.get_by_test_id("analyze-submit").click()

        # Workspace verification
        page.get_by_test_id("tree-root").wait_for(state="visible", timeout=10000)
        page.get_by_test_id("doc-panel").wait_for(state="visible", timeout=10000)
        assert page.get_by_test_id("doc-summary").is_visible()
        assert page.get_by_test_id("doc-evidence").is_visible()
        # Select the first leaf symbol in the tree to inspect symbol docs & grounding badge
        page.locator('[data-testid="tree-root"] [role="treeitem"]:not([aria-expanded])').first.click()
        page.get_by_test_id("grounding-badge").wait_for(state="visible", timeout=10000)
        assert page.get_by_test_id("grounding-badge").is_visible()

        # Right-pane tabs: Diagrams, Insights, Export
        page.get_by_test_id("tab-diagrams").click()
        page.get_by_test_id("diagram-canvas").wait_for(state="visible", timeout=10000)

        page.get_by_test_id("tab-insights").click()
        page.get_by_test_id("tab-export").click()
        assert page.get_by_test_id("export-md").is_visible()
        assert page.get_by_test_id("export-json").is_visible()

        assert not xss_triggered
        assert page.evaluate("window.__xss_ran") is False
        browser.close()


def test_e2e_mock_error_rate_limit(static_server_url: str) -> None:
    """Verify ?mock=1&scenario=error_rate_limit surfaces rate-limit error cleanly."""
    sync_playwright = _require_playwright()

    with sync_playwright() as p:
        browser = _launch_chromium(p)

        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.goto(f"{static_server_url}/?mock=1&scenario=error_rate_limit", wait_until="networkidle")
        page.get_by_test_id("analyze-input-code").fill("def ping():\n    return 1\n")
        page.get_by_test_id("analyze-submit").click()

        # Either inline error or global error-banner should appear
        page.wait_for_timeout(500)
        body_text = page.locator("body").inner_text().lower()
        assert "rate" in body_text or "limit" in body_text or page.get_by_test_id("error-banner").is_visible()
        browser.close()
