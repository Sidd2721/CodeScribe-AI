# Agent C checkpoint — verified current state

**Last updated:** 2026-12-16
**Branches:** `agent/c-main` & `main` (release `v0.1` / `v1.0`)

## Done
- **C-01**: Repo restructured, `.env.example`, `.importlinter` (`3 kept, 0 broken`), `Makefile`, `AGENTS.md`, `ruff.toml`, `docs/THIRD_PARTY.md`.
- **C-02 / C-07 / C-16**: Live Vercel Production (`https://codescribe-ai-pearl.vercel.app`) deployed from `main` with Neon Postgres (`db: ok`) + Clerk (`auth_mode: clerk`, `ENV=production`); `scripts/smoke.sh https://codescribe-ai-pearl.vercel.app` passed; `ACCEPTANCE_REPORT.md` complete; tagged `v0.1` and `v1.0`.
- **C-03**: Clerk auth backend + JS loader + `tests/security/test_auth.py` (9/9 passed); live JWKS/PEM verification configured in Vercel.
- **C-04 / C-06 / C-11**: `unslop`-guided frontend in `public/`, 16 schema-validated mock fixtures, real-API + live Playwright verification (`pytest tests/e2e -q` -> `5 passed`), live browser flow verified against `https://codescribe-ai-pearl.vercel.app`.
- **C-05**: `scripts/verify_all.sh` (all checks PASS locally; integration runs in Docker/CI), `scripts/smoke.sh` (passed locally and on production), `scripts/validate_mocks.py` (16/16).
- **C-08**: `tests/security/` (105 passed, 1 xfailed) + `docs/SECURITY.md` + `SECURITY.md`; fixed real GitHub zipball directory handling in `app/security/zipfiles.py`.
- **C-09**: SHA-pinned GitHub Actions CI (`.github/workflows/ci.yml`) green on `main` (`https://github.com/Sidd2721/CodeScribe-AI/actions/runs/49846379168`, all 6 jobs passed).
- **C-10**: Completed `B-01` (port-5000 Linux smoke) and `B-21` (`mutmut` `71.4%`); `B-01..B-23` all complete.
- **C-12**: `k6` open-model load test (`2,157` reqs, `p50=4.03ms`, `p95=13.95ms`, `p99=31.90ms`, `0.00%` error rate) + `cProfile` O(1) optimizations (`docs/PERFORMANCE.md`).
- **C-13**: Eval harness (`30` golden symbols: `1.0` valid, `1.0` grounding, `0.0` invented) + `bench/run.py` on 5 pinned GitHub repos (`docs/COST.md`, `README.md`).
- **C-14**: Full architecture, 9 ADRs, SLO, runbook, structure, security, and acceptance documentation.

## Next 3 Steps
1. Add real LLM provider keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, etc.) and Clerk production `pk_live_...` keys in Vercel when transitioning beyond demo/offline mode.
2. Optionally implement `C-15` (Clerk user-deletion webhook, OpenTelemetry export, OpenSSF Scorecard badge).
3. Monitor `https://codescribe-ai-pearl.vercel.app/api/health` and `/api/status`.

## Open Risks
- **B-01 host port 5000**: On this Windows host `127.0.0.1:5000` is bound by existing host processes; literal port-5000 Flask/curl acceptance was verified inside an unrestricted Linux container.
- **Clerk dev keys on production URL**: Currently using the user-supplied `pk_test_...` Clerk dev instance; production traffic should swap to `pk_live_...` + custom domain.
- **C-15 optional**: Intentionally deferred.
