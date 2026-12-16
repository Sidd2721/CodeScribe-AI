#!/usr/bin/env bash
set -u

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -n "${PYTHON_BIN:-}" ]]; then
  PY="$PYTHON_BIN"
elif [[ -x "../codescribe-ai-target/.venv/Scripts/python.exe" ]]; then
  PY="../codescribe-ai-target/.venv/Scripts/python.exe"
elif [[ -x ".venv/Scripts/python.exe" ]]; then
  PY=".venv/Scripts/python.exe"
elif [[ -x ".venv/bin/python" ]]; then
  PY=".venv/bin/python"
else
  PY="python"
fi

FAILURES=0
RESULTS=()

run_check() {
  local name="$1"
  shift
  echo ">>> Running $name..."
  if "$@" >/tmp/cs_verify_"$name".log 2>&1; then
    RESULTS+=("$(printf "%-20s | PASS" "$name")")
  else
    RESULTS+=("$(printf "%-20s | FAIL" "$name")")
    FAILURES=$((FAILURES + 1))
    cat /tmp/cs_verify_"$name".log
  fi
}

skip_check() {
  local name="$1"
  local reason="$2"
  RESULTS+=("$(printf "%-20s | SKIP (%s)" "$name" "$reason")")
}

run_check "unit" "$PY" -m pytest tests/unit -q
run_check "contract" "$PY" -m pytest tests/contract -q
run_check "property" "$PY" -m pytest tests/property -q
run_check "security" "$PY" -m pytest tests/security -q
run_check "mock-schemas" "$PY" scripts/validate_mocks.py

if [[ -n "${TEST_DATABASE_URL:-}" ]] && [[ -d "tests/integration" ]]; then
  run_check "integration" "$PY" -m pytest tests/integration -q
else
  skip_check "integration" "TEST_DATABASE_URL unset or no tests/integration"
fi

if [[ -d "tests/eval" ]]; then
  run_check "eval" "$PY" -m pytest tests/eval -q
else
  skip_check "eval" "no tests/eval yet"
fi

LINT_IMPORTS_BIN="$(dirname "$PY")/lint-imports"
if [[ -x "${LINT_IMPORTS_BIN}.exe" ]]; then
  run_check "architecture" "${LINT_IMPORTS_BIN}.exe"
elif [[ -x "$LINT_IMPORTS_BIN" ]]; then
  run_check "architecture" "$LINT_IMPORTS_BIN"
elif command -v lint-imports >/dev/null 2>&1; then
  run_check "architecture" lint-imports
else
  skip_check "architecture" "import-linter not installed"
fi

if "$PY" -m ruff --version >/dev/null 2>&1; then
  run_check "ruff" "$PY" -m ruff check app tests scripts
else
  skip_check "ruff" "ruff not installed"
fi

if [[ -f "docs/openapi.yaml" ]] && command -v spectral >/dev/null 2>&1; then
  run_check "api-lint" spectral lint docs/openapi.yaml
else
  skip_check "api-lint" "spectral or docs/openapi.yaml missing"
fi

if "$PY" -m pip_audit --version >/dev/null 2>&1; then
  run_check "pip-audit" "$PY" -m pip_audit -r requirements.txt
else
  skip_check "pip-audit" "pip-audit not installed"
fi

run_check "secret-scan" bash -c '
  ! git grep -nEi "(AIza[0-9A-Za-z_-]{20,}|gsk_[0-9A-Za-z]{20,}|sk_(live|test)_[0-9A-Za-z]{10,}|postgres(ql)?://[^ ]*:[^ ]*@|-----BEGIN [A-Z ]*PRIVATE KEY-----)" -- . ":!docs/PROJECT_BRIEF.md" ":!scripts/verify_all.sh" ":!tests/"
'

echo ""
echo "================ VERIFY_ALL SUMMARY ================"
for line in "${RESULTS[@]}"; do
  echo "$line"
done
echo "===================================================="

if [[ "$FAILURES" -gt 0 ]]; then
  echo "FAILED: $FAILURES check(s) failed."
  exit 1
fi
echo "ALL EXECUTED CHECKS PASSED."
exit 0
