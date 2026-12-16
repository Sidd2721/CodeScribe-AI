"""Browser E2E smoke tests against the live Flask API (`api.index`) using Playwright."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.request

import pytest

playwright = pytest.importorskip("playwright.sync_api")


@pytest.fixture(scope="module")
def live_server():
    env = os.environ.copy()
    env.update({"ENV": "local", "AUTH_MODE": "dev", "CODESCRIBE_FAKE_LLM": "1"})
    proc = subprocess.Popen(
        [sys.executable, "-m", "flask", "--app", "api.index", "run", "--port", "5066"],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    url = "http://127.0.0.1:5066"
    for _ in range(30):
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1) as resp:
                if resp.status == 200:
                    break
        except Exception:
            time.sleep(0.5)
    try:
        yield url
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def test_real_api_quick_paste_docs_diagram_export_and_xss_neutralized(live_server: str) -> None:
    with playwright.sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except (OSError, RuntimeError) as exc:
            pytest.skip(f"Chromium unavailable: {exc}")
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        dialogs: list[str] = []
        page.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
        page.add_init_script("window.__xss_ran = false;")

        page.goto(live_server, wait_until="networkidle")
        page.get_by_test_id("analyze-mode-quick").click()
        page.get_by_test_id("analyze-input-code").fill(
            "def greet(name: str) -> str:\n    '''<img src=x onerror=\"window.__xss_ran=true;alert(1)\">'''\n    return f'hi {name}'\n"
        )
        page.get_by_test_id("analyze-submit").click()

        page.get_by_test_id("tree-root").wait_for(state="visible", timeout=15_000)
        page.get_by_test_id("doc-panel").wait_for(state="visible", timeout=15_000)
        page.locator('[data-testid="tree-root"] [role="treeitem"]:not([aria-expanded])').first.click()
        page.get_by_test_id("grounding-badge").wait_for(state="visible", timeout=10_000)

        page.get_by_test_id("tab-diagrams").click()
        page.get_by_test_id("diagram-canvas").wait_for(state="visible", timeout=10_000)

        page.get_by_test_id("tab-export").click()
        assert page.get_by_test_id("export-md").is_visible()
        assert page.get_by_test_id("export-json").is_visible()

        assert dialogs == []
        assert page.evaluate("window.__xss_ran") is False
        browser.close()


def test_signed_in_fake_provider_real_api_flow(live_server: str) -> None:
    with playwright.sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except (OSError, RuntimeError) as exc:
            pytest.skip(f"Chromium unavailable: {exc}")
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.add_init_script("window.localStorage.setItem('codescribe_dev_user', 'browser-user');")
        page.goto(live_server, wait_until="networkidle")

        page.wait_for_function(
            "document.querySelector('#user-label')?.textContent.includes('browser-user')",
            timeout=10_000,
        )
        page.get_by_test_id("analyze-mode-standard").click()
        page.get_by_test_id("analyze-input-code").fill(
            "def first():\n    return 1\n\ndef second():\n    return first()\n"
        )
        page.get_by_test_id("analyze-submit").click()

        page.get_by_test_id("tree-root").wait_for(state="visible", timeout=20_000)
        page.get_by_test_id("doc-panel").wait_for(state="visible", timeout=10_000)
        page.locator('[data-testid="tree-root"] [role="treeitem"]:not([aria-expanded])').first.click()
        page.get_by_test_id("grounding-badge").wait_for(state="visible", timeout=10_000)
        browser.close()
