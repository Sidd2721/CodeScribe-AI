#!/usr/bin/env bash
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -x ".venv/Scripts/python.exe" ]]; then
  PY=".venv/Scripts/python.exe"
  BIN_DIR=".venv/Scripts"
elif [[ -x ".venv/bin/python" ]]; then
  PY=".venv/bin/python"
  BIN_DIR=".venv/bin"
elif command -v python3 >/dev/null 2>&1; then
  PY="python3"
  BIN_DIR=""
else
  PY="python"
  BIN_DIR=""
fi

RESULTS=()
FAILED=0

record() {
  local name="$1"
  local status="$2"
  local note="$3"
  RESULTS+=("$(printf "%-20s | %-6s | %s" "$name" "$status" "$note")")
}

run_check() {
  local name="$1"
  shift
  echo ">>> Running $name: $*"
  if "$@"; then
    record "$name" "PASS" "ok"
  else
    local rc=$?
    record "$name" "FAIL" "exit $rc"
    FAILED=1
  fi
}

skip_check() {
  local name="$1"
  local reason="$2"
  echo ">>> Skipping $name: $reason"
  record "$name" "SKIP" "$reason"
}

run_check "unit" "$PY" -m pytest tests/unit -q
run_check "contract" "$PY" -m pytest tests/contract -q
run_check "property" "$PY" -m pytest tests/property -q
run_check "security" "$PY" -m pytest tests/security -q

if [[ -n "${TEST_DATABASE_URL:-}" ]]; then
  run_check "integration" "$PY" -m pytest tests/integration -q
else
  skip_check "integration" "TEST_DATABASE_URL not set"
fi

if [[ -d "tests/eval" ]]; then
  run_check "eval" "$PY" -m pytest tests/eval -q
else
  skip_check "eval" "tests/eval not present"
fi

if [[ -n "$BIN_DIR" && -x "$BIN_DIR/lint-imports.exe" ]]; then
  run_check "architecture" "$BIN_DIR/lint-imports.exe"
elif [[ -n "$BIN_DIR" && -x "$BIN_DIR/lint-imports" ]]; then
  run_check "architecture" "$BIN_DIR/lint-imports"
elif command -v lint-imports >/dev/null 2>&1; then
  run_check "architecture" lint-imports
else
  run_check "architecture" "$PY" -m importlinter.cli
fi

run_check "lint" "$PY" -m ruff check app tests scripts
run_check "typecheck" "$PY" -m mypy app --ignore-missing-imports

if [[ -f "docs/openapi.yaml" ]] && command -v spectral >/dev/null 2>&1; then
  run_check "api-lint" spectral lint docs/openapi.yaml
else
  skip_check "api-lint" "docs/openapi.yaml or spectral missing"
fi

run_check "pip-audit" "$PY" -m pip_audit -r requirements.txt --no-deps --disable-pip

run_check "secret-scan" "$PY" -c '
import re, subprocess, sys
from pathlib import Path

patterns = [
    re.compile(r"sk_live_[0-9a-zA-Z]{20,}"),
    re.compile(r"AIza[0-9A-Za-z_-]{35}"),
    re.compile(r"ghp_[0-9A-Za-z]{36}"),
    re.compile(r"gsk_[0-9A-Za-z]{20,}"),
    re.compile(r"sk-or-v1-[0-9a-f]{20,}"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
]
files = subprocess.check_output(["git", "ls-files"], text=True).splitlines()
hits = []
for f in files:
    if f.startswith("tests/") or f == ".env.example":
        continue
    p = Path(f)
    if not p.is_file():
        continue
    try:
        text = p.read_text(encoding="utf-8", errors="ignore")
    except Exception:
        continue
    for pat in patterns:
        if pat.search(text):
            hits.append(f"{f}: matched {pat.pattern}")
if hits:
    print("\n".join(hits))
    sys.exit(1)
print("No secrets found in tracked non-test files.")
'

run_check "mock-schema-check" "$PY" scripts/validate_mocks.py

echo ""
echo "========================================================================"
printf "%-20s | %-6s | %s\n" "CHECK" "STATUS" "NOTE"
echo "------------------------------------------------------------------------"
for line in "${RESULTS[@]}"; do
  echo "$line"
done
echo "========================================================================"

exit "$FAILED"
