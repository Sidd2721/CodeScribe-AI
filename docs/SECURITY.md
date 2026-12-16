# Security Policy & Threat Model

## Vulnerability Disclosure
To report a security issue, email `security@codescribe-ai.example` with reproduction steps. Do not open public issues for undisclosed vulnerabilities.

## Threat Model Summary
CodeScribe AI ingests untrusted Python source code, GitHub repository URLs, and `.zip` archives, and renders AI-generated or deterministic Markdown and Mermaid diagrams in the browser.

## Attack / Expected / Actual Matrix
| Attack / Threat | Expected Defense | Actual Implementation & Verification |
|---|---|---|
| **Arbitrary code execution via analyzed Python** | AST-only (`ast.parse`); never `exec`, `eval`, `import`, `subprocess`, `pickle`, `inspect` | Enforced in `app/analysis/`; verified by `test_static_scan_bans_dangerous_execution_primitives_in_app` |
| **SSRF via GitHub URL or redirects** | HTTPS + `github.com` only, no IP literals/userinfo/ports, redirect hop allowlist | `parse_github_url` & `validate_redirect_hop` in `app/security/github.py`; verified by `test_ssrf_hostile_urls_rejected` (40+ URLs) |
| **Zip slip / symlink / bomb / count flood** | Reject `..`, leading `/`, drive letters, symlinks, oversize & high-ratio entries | `safe_extract_zip` in `app/security/zipfiles.py`; verified by `test_zip_rejects_*` |
| **Secret leakage to DB, logs, or LLMs** | Pattern + entropy redaction before storage/LLM; logs emit counts only | `scan_and_redact` in `app/security/redaction.py`; verified by `test_secret_redaction_strips_secrets_from_output_and_findings` |
| **Prompt injection in source code** | Random per-request delimiter + strict JSON schema + deterministic verifier | `wrap_untrusted_code` in `app/security/wrappers.py`; verified by `test_wrap_untrusted_code_uses_random_delimiter` |
| **XSS in UI, Markdown, Mermaid, HTML export** | `DOMPurify.sanitize`, Mermaid `securityLevel: strict`, `html.escape` in exports, CSP | `public/js/render.js`, `vercel.json` CSP, `app/render/export.py`; verified by `test_xss_corpus_neutralized_in_html_export_and_mermaid` |
| **Forged / expired / cross-origin JWT** | Networkless PEM verification (`CLERK_JWT_KEY`) + `authorized_parties` + fail-closed prod | `app/auth/verifier.py`; verified by `tests/security/test_auth.py` (8 tests) |
| **Cross-user job enumeration** | Owner check returns `404 NOT_FOUND` instead of `403` | `app/routes.py::_job`; verified by `test_ownership_isolation_returns_404_for_other_user` |
