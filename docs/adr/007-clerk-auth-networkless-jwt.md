# ADR-007: Clerk Auth with Networkless `CLERK_JWT_KEY` Verification

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
CodeScribe AI needs user authentication to gate AI-mode jobs, GitHub/zip imports, job history, and `export`/`erase-my-data` compliance endpoints, while keeping anonymous `quick` paste friction-free. Rolling custom password hashing, session rotation, email verification, and WebAuthn/MFA is error-prone and out of scope for a lean serverless app.

## Decision
Delegate identity management to **Clerk** (`clerk-backend-api` on the backend, Clerk JS SDK in `public/js/auth.js`), with **networkless JWT verification**:
- The backend verifies incoming `Authorization: Bearer <token>` headers using `authenticate_request` with `jwt_key=CLERK_JWT_KEY` (the PEM public key), `accepts_token=["session_token"]`, and `authorized_parties=CLERK_AUTHORIZED_PARTIES`.
- `CLERK_SECRET_KEY` is **not** required for request verification, avoiding outbound network calls to Clerk on every API request.
- `AUTH_MODE=dev` (accepting `X-Dev-User`) is permitted **only** when `ENV != "production"`; `app/config.py` refuses to start if `ENV=production` and `AUTH_MODE != "clerk"`.
- Cross-user job access returns `404 NOT_FOUND` (not `403`) to prevent job ID enumeration.

## Alternatives Considered
1. **Self-built auth (Flask-Login / custom JWTs / Keycloak):** High security maintenance burden (password resets, brute-force protection, MFA) and extra infrastructure if hosting Keycloak.
2. **Online Clerk session verification via `CLERK_SECRET_KEY`:** Adds an external network round-trip per API request, increasing tail latency and coupling API availability to Clerk's backend API.

## Consequences
- **Positive:** Zero-latency, networkless token verification in serverless functions; strict origin binding via `CLERK_AUTHORIZED_PARTIES`; fail-closed production guard (`AC-25`).
- **Negative:** Clerk development instances are capped at 100 users and require exact preview origin URLs in `CLERK_AUTHORIZED_PARTIES`; key rotation requires updating `CLERK_JWT_KEY` in environment variables.
