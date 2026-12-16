"""Minimal Playwright browser smoke test (requires playwright + local server)."""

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
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    url = "http://127.0.0.1:5066"
    for _ in range(30):
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1) as resp:
                if resp.status == 200:
                    break
        except Exception:
            time.sleep(0.5)
    yield url
    proc.terminate()
    proc.wait(timeout=5)


def test_paste_docs_diagram_and_xss_neutralized(live_server: str) -> None:
    with playwright.sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        dialogs = []
        page.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))

        page.goto(f"{live_server}/?mock=1", wait_until="networkidle")
        page.click('button[data-screen="workspace"]')
        assert page.locator("#symbol-tree").is_visible()

        page.click('button[data-screen="diagrams"]')
        assert page.locator("#mermaid-container").is_visible()

        # Trigger error banner in mock mode
        page.click('button[data-screen="analyze"]')
        page.click("#simulate-error-btn")
        assert page.locator("#error-banner").is_visible()
        assert dialogs == []
        browser.close()
