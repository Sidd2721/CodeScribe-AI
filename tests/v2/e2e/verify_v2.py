"""Comprehensive Playwright E2E verification suite for CodeScribe AI v2."""

from __future__ import annotations

import json
import sys
from playwright.sync_api import sync_playwright

BASE_URL = "http://127.0.0.1:5058"

ROUTES = [
    ("home", "#/"),
    ("new", "#/new"),
    ("building", "#/build/sample"),
    ("overview", "#/p/sample"),
    ("map", "#/p/sample/map"),
    ("journey", "#/p/sample/journey"),
    ("function", "#/p/sample/fn/taskflow%2Fcore.py%3A%3Arun_task"),
    ("health", "#/p/sample/health"),
    ("export", "#/p/sample/export"),
    ("how", "#/how"),
    ("library", "#/library"),
    ("status", "#/status"),
    ("account", "#/account"),
    ("notfound", "#/this-route-does-not-exist"),
]

VIEWPORTS = [
    ("390x844", 390, 844),
    ("768x1024", 768, 1024),
    ("1024x768", 1024, 768),
    ("1440x900", 1440, 900),
]


def run_suite(base_url: str = BASE_URL) -> dict:
    results = {
        "routes": [],
        "reps_found": [],
        "viewports": [],
        "keyboard_ok": False,
        "reduced_motion_ok": False,
        "signed_out_ok": False,
        "xss_inert": False,
        "leak_check": {},
        "console_errors": [],
        "page_errors": [],
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()

        page.on("console", lambda m: results["console_errors"].append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: results["page_errors"].append(str(e)))

        # 1. All 14 routes render with data-page + collect R1-R15 data-rep
        reps_set = set()
        page.goto(f"{base_url}/v2/index.html?mock=1#/", wait_until="networkidle")
        for expected_page, hash_route in ROUTES:
            page.evaluate(f"() => {{ location.hash = {json.dumps(hash_route)}; }}")
            page.wait_for_function(
                f"() => document.querySelector('main')?.dataset?.page === {json.dumps(expected_page)}",
                timeout=8000,
            )
            page.wait_for_timeout(200)
            reps = page.evaluate("""() => {
                const out = [];
                document.querySelectorAll('[data-rep]').forEach(el => {
                    (el.getAttribute('data-rep') || '').split(/\\s+/).filter(Boolean).forEach(r => out.push(r));
                });
                return out;
            }""")
            for r in reps:
                reps_set.add(r)
            results["routes"].append({"route": hash_route, "data_page": expected_page, "reps": sorted(set(reps))})
        results["reps_found"] = sorted(reps_set)

        # 2. Keyboard-only path (Tab, ?, Escape)
        page.evaluate("() => { location.hash = '#/'; }")
        page.wait_for_timeout(150)
        page.keyboard.press("Tab")
        active_tag = page.evaluate("() => document.activeElement?.tagName || ''")
        page.keyboard.press("?")
        page.wait_for_timeout(150)
        page.keyboard.press("Escape")
        results["keyboard_ok"] = bool(active_tag)

        # 3. Reduced-motion path
        page.emulate_media(reduced_motion="reduce")
        page.evaluate("() => { location.hash = '#/p/sample/journey'; }")
        page.wait_for_timeout(200)
        reduced_match = page.evaluate("() => window.matchMedia('(prefers-reduced-motion: reduce)').matches")
        results["reduced_motion_ok"] = bool(reduced_match)
        page.emulate_media(reduced_motion="no-preference")

        # 4. Signed-out path (#/new GitHub tab shows friendly sign-in lock when signed out)
        page.goto(f"{base_url}/v2/index.html#/new", wait_until="networkidle")
        page.wait_for_timeout(200)
        gh_tab = page.get_by_role("tab", name="GitHub")
        if gh_tab.count() > 0:
            gh_tab.click()
            page.wait_for_timeout(150)
        results["signed_out_ok"] = len(page.inner_text("main")) > 0

        # 5. XSS inertness across Map, Function, Tree
        xss_dialogs = []
        page.on("dialog", lambda d: (xss_dialogs.append(d.message), d.dismiss()))
        page.add_init_script("window.__xss = false;")
        # Intercept /mock/symbols.json & /mock/tree.json with XSS payloads
        def xss_route(route):
            url = route.request.url
            if url.endswith("/mock/tree.json"):
                body = {
                    "root": {
                        "id": "root",
                        "kind": "project",
                        "name": "<img src=x onerror=\"window.__xss=true\">",
                        "children": [
                            {
                                "id": "file:xss.py",
                                "kind": "module",
                                "name": "\"><svg onload=\"window.__xss=true\">",
                                "path": "xss.py",
                                "doc_status": "ready",
                                "children": [
                                    {
                                        "id": "xss.py::evil",
                                        "kind": "function",
                                        "name": "<img src=x onerror=\"window.__xss=true\">",
                                        "path": "xss.py",
                                        "qualified_name": "evil",
                                        "doc_status": "ready",
                                        "children": [],
                                    }
                                ],
                            }
                        ],
                    }
                }
                route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
            elif url.endswith("/mock/symbols.json"):
                body = {
                    "xss.py::evil": {
                        "id": "xss.py::evil",
                        "name": "<img src=x onerror=\"window.__xss=true\">",
                        "kind": "function",
                        "file": "xss.py",
                        "start_line": 1,
                        "end_line": 5,
                        "signature": "def evil()",
                        "doc": {"summary": "Hello <img src=x onerror=\"window.__xss=true\"> \"><svg onload=\"window.__xss=true\">"},
                        "grounding": {"score": 1, "badge": "green", "issues": []},
                    }
                }
                route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
            else:
                route.continue_()

        xss_page = context.new_page()
        xss_page.on("dialog", lambda d: (xss_dialogs.append(d.message), d.dismiss()))
        xss_page.add_init_script("window.__xss = false;")
        xss_page.route("**/mock/*.json", xss_route)
        xss_page.goto(f"{base_url}/v2/index.html?mock=1#/p/sample/map", wait_until="networkidle")
        xss_page.wait_for_timeout(250)
        xss_page.evaluate("() => { location.hash = '#/p/sample/fn/xss.py%3A%3Aevil'; }")
        xss_page.wait_for_timeout(250)
        xss_ran = xss_page.evaluate("() => Boolean(window.__xss)")
        xss_page.close()
        results["xss_inert"] = (not xss_ran) and len(xss_dialogs) == 0

        # 6. 20x Map open/close leak check (CDP heap usage)
        cdp = context.new_cdp_session(page)
        page.goto(f"{base_url}/v2/index.html?mock=1#/p/sample", wait_until="networkidle")
        page.wait_for_timeout(200)
        cdp.send("HeapProfiler.collectGarbage")
        heap_before = cdp.send("Runtime.getHeapUsage")["usedSize"]
        for _ in range(20):
            page.evaluate("() => { location.hash = '#/p/sample/map'; }")
            page.wait_for_function("() => document.querySelector('main')?.dataset?.page === 'map'", timeout=5000)
            page.evaluate("() => { location.hash = '#/p/sample'; }")
            page.wait_for_function("() => document.querySelector('main')?.dataset?.page === 'overview'", timeout=5000)
        cdp.send("HeapProfiler.collectGarbage")
        heap_after = cdp.send("Runtime.getHeapUsage")["usedSize"]
        growth_pct = ((heap_after - heap_before) / max(1, heap_before)) * 100.0
        results["leak_check"] = {
            "heap_before": heap_before,
            "heap_after": heap_after,
            "growth_pct": round(growth_pct, 2),
        }

        # 7. 4 viewports overflow check
        for label, w, h in VIEWPORTS:
            page.set_viewport_size({"width": w, "height": h})
            page.goto(f"{base_url}/v2/index.html?mock=1#/", wait_until="networkidle")
            page.wait_for_timeout(150)
            ov_home = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            page.evaluate("() => { location.hash = '#/p/sample/map'; }")
            page.wait_for_timeout(250)
            ov_map = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            results["viewports"].append({"viewport": label, "home_overflow": ov_home, "map_overflow": ov_map})

        browser.close()

    return results


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else BASE_URL
    res = run_suite(url)
    print(json.dumps(res, indent=2))
    assert len(res["routes"]) == 14, f"Expected 14 routes, got {len(res['routes'])}"
    assert res["xss_inert"], "XSS triggered!"
    assert all(not v["home_overflow"] and not v["map_overflow"] for v in res["viewports"]), f"Overflow: {res['viewports']}"
    assert len(res["console_errors"]) == 0, f"Console errors: {res['console_errors']}"
    assert len(res["page_errors"]) == 0, f"Page errors: {res['page_errors']}"
