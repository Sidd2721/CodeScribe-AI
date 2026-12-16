# ADR-0009: Pinned Supply Chain and Security Gates

## Context
Dependencies and GitHub Actions workflows are common supply-chain attack vectors.

## Decision
Pin exact versions in `requirements.txt` and `requirements-dev.txt`, pin all GitHub Actions by 40-char commit SHA, configure Dependabot with a 14-day release cooldown, and run `pip-audit`, `bandit`, secret scan, and CycloneDX SBOM generation in CI.

## Alternatives Considered
- **Floating `>=` requirements and `@v4` action tags**: Vulnerable to upstream compromise or silent breaking releases.

## Consequences
- Reproducible builds and automated vulnerability/SBOM tracking.
