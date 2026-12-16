#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:5000}"
BASE_URL="${BASE_URL%/}"

echo "Smoke testing $BASE_URL ..."

curl -fsS "$BASE_URL/api/health" | grep -q '"status":"ok"'
echo "OK: /api/health"

curl -fsS "$BASE_URL/api/config" | grep -q '"auth_mode"'
echo "OK: /api/config"

# Error envelope check (EMPTY_INPUT -> 400 problem+json)
err_code=$(curl -sS -o /tmp/cs_err.json -w "%{http_code}" -X POST "$BASE_URL/api/analyze" \
  -H "Content-Type: application/json" \
  -d '{"source":{"kind":"paste","code":""},"mode":"quick"}')
if [[ "$err_code" != "400" ]]; then
  echo "FAIL: expected 400 for empty paste, got $err_code"
  cat /tmp/cs_err.json
  exit 1
fi
echo "OK: error envelope (400 EMPTY_INPUT)"

# Quick paste flow
analyze_json=$(curl -fsS -X POST "$BASE_URL/api/analyze" \
  -H "Content-Type: application/json" \
  -d '{"source":{"kind":"paste","code":"def greet(name: str) -> str:\n    \"\"\"Greet user.\"\"\"\n    return f\"hi {name}\"\n"},"mode":"quick"}')

job_id=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["job_id"])' "$analyze_json" 2>/dev/null || python -c 'import json,sys; print(json.loads(sys.argv[1])["job_id"])' "$analyze_json")
echo "OK: /api/analyze quick -> job_id=$job_id"

curl -fsS "$BASE_URL/api/jobs/$job_id/tree" | grep -q '"root"'
echo "OK: /api/jobs/$job_id/tree"

curl -fsS "$BASE_URL/api/jobs/$job_id/graph" | grep -q '"nodes"'
echo "OK: /api/jobs/$job_id/graph"

curl -fsS "$BASE_URL/api/jobs/$job_id/diagram?type=architecture" | grep -q '"mermaid"'
echo "OK: /api/jobs/$job_id/diagram"

curl -fsS "$BASE_URL/api/jobs/$job_id/insights" | grep -q '"coverage"'
echo "OK: /api/jobs/$job_id/insights"

curl -fsS "$BASE_URL/api/jobs/$job_id/overview" | grep -q '"summary"'
echo "OK: /api/jobs/$job_id/overview"

curl -fsS "$BASE_URL/api/jobs/$job_id/export?format=json" | grep -q '"job_id"'
echo "OK: /api/jobs/$job_id/export?format=json"

if [[ "${CODESCRIBE_FAKE_LLM:-0}" == "1" ]]; then
  std_json=$(curl -fsS -X POST "$BASE_URL/api/analyze" \
    -H "Content-Type: application/json" \
    -H "X-Dev-User: smoke_user" \
    -d '{"source":{"kind":"paste","code":"def add(a: int, b: int) -> int:\n    return a + b\n"},"mode":"standard"}')
  std_id=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["job_id"])' "$std_json" 2>/dev/null || python -c 'import json,sys; print(json.loads(sys.argv[1])["job_id"])' "$std_json")
  curl -fsS -X POST "$BASE_URL/api/jobs/$std_id/advance" -H "X-Dev-User: smoke_user" | grep -q '"job_id"'
  echo "OK: standard mode advance -> job_id=$std_id"
fi

echo "SMOKE TEST PASSED"
