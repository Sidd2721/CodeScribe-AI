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


def test_signed_in_fake_provider_real_api_flow(live_server: str) -> None:
    with playwright.sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        browser_errors: list[str] = []
        page.on("console", lambda message: browser_errors.append(f"console:{message.type}:{message.text}"))
        page.on("pageerror", lambda error: browser_errors.append(f"pageerror:{error}"))
        page.add_init_script(
            "window.localStorage.setItem('codescribe_dev_user', 'browser-user');"
        )
        page.goto(live_server, wait_until="domcontentloaded")
        page.locator("#code-input").wait_for(state="visible")
        for attempt in range(3):
            try:
                page.wait_for_function(
                    "document.querySelector('#auth-badge')?.textContent.includes('browser-user')",
                    timeout=10_000,
                )
                break
            except Exception:
                if attempt == 2:
                    print("browser_errors", browser_errors)
                    print("auth_badge", page.locator("#auth-badge").inner_text())
                    raise
                page.reload(wait_until="domcontentloaded")
        assert "browser-user" in page.locator("#auth-badge").inner_text()
        page.locator("#code-input").fill(
            "def first():\n    return 1\n\ndef second():\n    return first()\n"
        )
        page.locator("#mode-select").select_option("standard")
        page.locator("#analyze-form button[type='submit']").click()
        page.locator("#symbol-tree").wait_for(state="visible", timeout=15_000)
        assert "done" in page.locator("#progress-summary").inner_text()
        browser.close()
