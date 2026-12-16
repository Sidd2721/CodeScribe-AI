#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:5000}"
BASE_URL="${BASE_URL%/}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ -x "$ROOT_DIR/.venv/Scripts/python.exe" ]]; then
  PY="$ROOT_DIR/.venv/Scripts/python.exe"
elif [[ -x "$ROOT_DIR/.venv/bin/python" ]]; then
  PY="$ROOT_DIR/.venv/bin/python"
elif command -v python3 >/dev/null 2>&1; then
  PY="python3"
else
  PY="python"
fi

echo "Running smoke tests against $BASE_URL"

# 1. Health
HEALTH_JSON="$(curl -fsS "$BASE_URL/api/health")"
"$PY" -c "import json,sys; d=json.loads(sys.argv[1]); assert d.get('status')=='ok', d; print('OK /api/health:', d)" "$HEALTH_JSON"

# 2. Config
CONFIG_JSON="$(curl -fsS "$BASE_URL/api/config")"
"$PY" -c "import json,sys; d=json.loads(sys.argv[1]); assert 'auth_mode' in d and 'limits' in d, d; print('OK /api/config')" "$CONFIG_JSON"

# 3. Error envelope (empty paste -> 400 application/problem+json)
ERR_HEADERS="$(mktemp)"
ERR_BODY="$(mktemp)"
trap 'rm -f "$ERR_HEADERS" "$ERR_BODY"' EXIT
ERR_CODE="$(curl -sS -D "$ERR_HEADERS" -o "$ERR_BODY" -w '%{http_code}' \
  -X POST "$BASE_URL/api/analyze" \
  -H 'Content-Type: application/json' \
  -d '{"source":{"kind":"paste","code":""},"mode":"quick"}')"
if [[ "$ERR_CODE" != "400" ]]; then
  echo "FAIL empty paste expected 400, got $ERR_CODE"
  cat "$ERR_BODY"
  exit 1
fi
grep -qi "application/problem+json" "$ERR_HEADERS" || { echo "FAIL expected application/problem+json"; cat "$ERR_HEADERS"; exit 1; }
"$PY" -c "import json,sys; d=json.load(open(sys.argv[1])); assert d.get('code')=='EMPTY_INPUT', d; print('OK error envelope:', d.get('code'))" "$ERR_BODY"

# 4. Quick paste flow
ANALYZE_JSON="$(curl -fsS -X POST "$BASE_URL/api/analyze" \
  -H 'Content-Type: application/json' \
  -d '{"source":{"kind":"paste","code":"def add(a: int, b: int) -> int:\n    \"\"\"Add two ints.\"\"\"\n    return a + b\n"},"mode":"quick"}')"
JOB_ID="$("$PY" -c "import json,sys; d=json.loads(sys.argv[1]); assert 'job_id' in d, d; print(d['job_id'])" "$ANALYZE_JSON")"
echo "OK /api/analyze (quick) job_id=$JOB_ID"

# 5. Tree + first symbol id
TREE_JSON="$(curl -fsS "$BASE_URL/api/jobs/$JOB_ID/tree")"
ENC_SYM_ID="$("$PY" -c "
import json, sys, urllib.parse
d = json.loads(sys.argv[1])
def find_sym(node):
    if node.get('kind') in ('function', 'method', 'class'):
        return node['id']
    for c in node.get('children', []):
        res = find_sym(c)
        if res:
            return res
    return None
sym = find_sym(d['root'])
assert sym, 'No symbol found in tree'
print(urllib.parse.quote(sym, safe=''))
" "$TREE_JSON")"
echo "OK /api/jobs/$JOB_ID/tree"

# 6. Symbol detail
SYM_JSON="$(curl -fsS "$BASE_URL/api/jobs/$JOB_ID/symbols/$ENC_SYM_ID")"
"$PY" -c "import json,sys; d=json.loads(sys.argv[1]); assert 'id' in d and 'doc' in d, d; print('OK /api/jobs/.../symbols/...')" "$SYM_JSON"

# 7. Diagram
DIAG_JSON="$(curl -fsS "$BASE_URL/api/jobs/$JOB_ID/diagram?type=architecture")"
"$PY" -c "import json,sys; d=json.loads(sys.argv[1]); assert 'mermaid' in d, d; print('OK /api/jobs/.../diagram')" "$DIAG_JSON"

# 8. Insights
INS_JSON="$(curl -fsS "$BASE_URL/api/jobs/$JOB_ID/insights")"
"$PY" -c "import json,sys; d=json.loads(sys.argv[1]); assert 'central' in d, d; print('OK /api/jobs/.../insights')" "$INS_JSON"

# 9. Export JSON
EXP_JSON="$(curl -fsS "$BASE_URL/api/jobs/$JOB_ID/export?format=json")"
"$PY" -c "import json,sys; json.loads(sys.argv[1]); print('OK /api/jobs/.../export?format=json')" "$EXP_JSON"

# 10. Optional standard-mode flow when CODESCRIBE_FAKE_LLM=1
if [[ "${CODESCRIBE_FAKE_LLM:-0}" == "1" ]]; then
  DEV_USER="${SMOKE_DEV_USER:-smoke_user}"
  STD_JSON="$(curl -fsS -X POST "$BASE_URL/api/analyze" \
    -H 'Content-Type: application/json' \
    -H "X-Dev-User: $DEV_USER" \
    -d '{"source":{"kind":"paste","code":"def greet(name: str) -> str:\n    return f\"hi {name}\"\n"},"mode":"standard"}')"
  STD_ID="$("$PY" -c "import json,sys; print(json.loads(sys.argv[1])['job_id'])" "$STD_JSON")"
  echo "OK /api/analyze (standard) job_id=$STD_ID"
  for _ in $(seq 1 10); do
    ADV_JSON="$(curl -fsS -X POST "$BASE_URL/api/jobs/$STD_ID/advance" -H "X-Dev-User: $DEV_USER")"
    DONE="$("$PY" -c "import json,sys; d=json.loads(sys.argv[1]); print('true' if d.get('done') else 'false')" "$ADV_JSON")"
    if [[ "$DONE" == "true" ]]; then
      echo "OK /api/jobs/$STD_ID/advance completed"
      break
    fi
    sleep 0.5
  done
fi

echo "Smoke test passed!"
