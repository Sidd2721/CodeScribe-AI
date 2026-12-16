# ADR-009: Pinned Supply Chain, Release-Age Cooldown, and CI Security Gates

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
CodeScribe AI ingests untrusted Python code and runs in a serverless environment with database and LLM API credentials. Supply-chain compromises (malicious PyPI releases, compromised GitHub Actions tags, or unpinned transitive upgrades) pose a high risk.

## Decision
Enforce a strict, automated software supply-chain policy:
1. **Exact Version Pinning:** All runtime (`requirements.txt`) and CI/dev tools are pinned to exact versions (`==`). New releases are avoided until they have baked for at least **14 days**.
2. **Dependabot Cooldown:** `.github/dependabot.yml` configures weekly updates for both `pip` and `github-actions` with `cooldown: default-days: 14`.
3. **SHA-Pinned GitHub Actions:** Every action in `.github/workflows/ci.yml` is pinned by full 40-character commit SHA with least-privilege `permissions: contents: read` and no secrets exposed to fork PRs.
4. **Automated CI Gates:** CI runs `pip-audit`, secret scanning, SAST, and generates an **SBOM** artifact on every run.

## Alternatives Considered
1. **Floating version ranges (`>=`, `~=`) and `@v4` Action tags:** Exposes builds to zero-day malicious package publishes and mutable GitHub tag hijacking.
2. **Manual-only dependency updates:** Leads to stale dependencies with unpatched CVEs.

## Consequences
- **Positive:** Reproducible builds across local `.venv`, CI, Vercel, and Render; strong defense against typosquatting and recently compromised releases (`AC-46`).
- **Negative:** Occasional version-resolution friction when pinning exact transitive-compatible versions (e.g., aligning `httpx` and `clerk-backend-api` versions in `requirements.txt`), and a 14-day wait before adopting non-emergency dependency updates.
