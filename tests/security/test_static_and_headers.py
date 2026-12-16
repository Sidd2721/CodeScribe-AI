"""Static AST safety scan, no-execution fixture, and security header tests (AC-40, AC-44)."""

from __future__ import annotations

import ast
from pathlib import Path

from flask import Response

from app.security import apply_security_headers, scan_and_redact, wrap_untrusted_code


REPO_ROOT = Path(__file__).resolve().parents[2]
APP_DIR = REPO_ROOT / "app"

BANNED_MODULES = {"importlib", "subprocess", "pickle", "marshal", "inspect"}
BANNED_BARE_CALLS = {"exec", "eval", "__import__"}


def _iter_app_python_files() -> list[Path]:
    return sorted(p for p in APP_DIR.rglob("*.py") if "__pycache__" not in p.parts)


def test_static_ast_scan_bans_dangerous_primitives_in_app() -> None:
    violations: list[str] = []

    for path in _iter_app_python_files():
        rel = path.relative_to(REPO_ROOT).as_posix()
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=rel)

        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    top = alias.name.split(".")[0]
                    if top in BANNED_MODULES:
                        violations.append(f"{rel}:{node.lineno}: banned import '{alias.name}'")
            elif isinstance(node, ast.ImportFrom):
                if node.module:
                    top = node.module.split(".")[0]
                    if top in BANNED_MODULES:
                        violations.append(f"{rel}:{node.lineno}: banned from-import '{node.module}'")
            elif isinstance(node, ast.Call):
                func = node.func
                if isinstance(func, ast.Name) and func.id in BANNED_BARE_CALLS:
                    violations.append(f"{rel}:{node.lineno}: banned call '{func.id}()'")
                elif isinstance(func, ast.Attribute) and isinstance(func.value, ast.Name):
                    pair = (func.value.id, func.attr)
                    if pair in {("os", "system"), ("os", "popen")}:
                        violations.append(f"{rel}:{node.lineno}: banned call '{func.value.id}.{func.attr}()'")
                    elif pair == ("yaml", "load"):
                        loader_kw = next((kw for kw in node.keywords if kw.arg == "Loader"), None)
                        is_safe = (
                            loader_kw is not None
                            and isinstance(loader_kw.value, ast.Attribute)
                            and loader_kw.value.attr in {"SafeLoader", "CSafeLoader"}
                        )
                        if not is_safe:
                            violations.append(f"{rel}:{node.lineno}: unsafe yaml.load() without SafeLoader")

    assert violations == [], "Banned dynamic execution or unsafe deserialization found:\n" + "\n".join(violations)


def test_malicious_fixture_causes_no_side_effects(tmp_path: Path) -> None:
    marker = tmp_path / "pwned.txt"
    malicious_source = (
        f"open({str(marker)!r}, 'w').write('executed')\n"
        "import os\n"
        "os.system('echo PWNED')\n"
        "eval('1 + 1')\n"
        "raise RuntimeError('must never execute')\n"
    )

    tree = ast.parse(malicious_source)
    redacted, _ = scan_and_redact(malicious_source, path="evil.py")
    wrapped = wrap_untrusted_code(redacted)

    assert isinstance(tree, ast.Module)
    assert "CODESCRIBE_UNTRUSTED_" in wrapped
    assert not marker.exists()


def test_security_headers_applied_correctly() -> None:
    resp = Response("ok", status=200)
    apply_security_headers(resp)

    csp = resp.headers.get("Content-Security-Policy", "")
    assert "frame-ancestors 'none'" in csp
    assert "default-src 'self'" in csp
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert resp.headers.get("X-Frame-Options") == "DENY"
