# ADR-0007: Clerk Authentication Instead of Self-Built Auth

## Context
The app needs secure user identity, session management, and per-user quotas without storing passwords or building auth flows from scratch.

## Decision
Use Clerk (`@clerk/clerk-js` in browser, `clerk-backend-api` networkless PEM verification in `app/auth/verifier.py`) with `AUTH_MODE=dev` strictly restricted to non-production (`ENV=local|test`).

## Alternatives Considered
- **Custom JWT + password auth**: High security surface area (password hashing, reset tokens, CSRF, OAuth).

## Consequences
- Networkless JWT verification in production via `CLERK_JWT_KEY` + `CLERK_AUTHORIZED_PARTIES`.
- App refuses to start if `ENV=production` and `AUTH_MODE!=clerk`.
