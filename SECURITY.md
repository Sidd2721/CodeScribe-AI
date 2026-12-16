# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in CodeScribe AI, please report it responsibly rather than opening a public issue.

- **Contact**: `security@codescribe.example` (replace with maintainer security contact before public launch)
- **What to include**:
  - Description of the vulnerability and potential impact
  - Steps to reproduce (URL, payload, or minimal proof of concept)
  - Affected component or endpoint (e.g., `app/security/`, `app/auth/`, `/api/analyze`)

## Response Targets

- **Acknowledgement**: within 48 hours of report receipt
- **Triage & Severity Assessment**: within 5 business days
- **Remediation**: critical and high-severity issues are prioritized for immediate patch and coordinated disclosure

## Scope Notes

- CodeScribe AI analyzes untrusted Python source code strictly via `ast.parse` and never executes or imports analyzed code.
- Please do not test against production deployments with automated scanners or high-volume traffic that degrades service for other users.
