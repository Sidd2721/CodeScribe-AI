# Clerk and Neon integration

CodeScribe AI is wired so credentials are injected at runtime, not stored in
the repository. `.env.example` contains names and placeholders only. Use the
same variable names in the local secret store, Vercel project settings, or a
deployment secret manager.

## Clerk

Set these values for a signed-in deployment:

- `AUTH_MODE=clerk`
- `CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `CLERK_JWT_KEY` (the PEM public verification key; preferred for networkless
  session-token verification)
- `CLERK_AUTHORIZED_PARTIES` as a comma-separated exact list of frontend
  origins, including the stable preview origin when preview auth is needed

The backend passes Flask's request directly to Clerk's
`authenticate_request`, restricts accepted tokens to session tokens, checks
authorized parties, and uses only the verified `sub` claim as `user_id`.
`CLERK_SECRET_KEY` is never returned by `/api/config` or written to logs.

This repository is Flask plus vanilla HTML/ES modules, so it intentionally does
not install `@clerk/nextjs` or create Next.js-only `proxy.ts`/`app/layout.tsx`
files. The browser integration in `public/js/auth.js` follows Clerk's current
ClerkJS CDN flow and requests a fresh `session.getToken()` for each API call.
If the project is later migrated to Next.js, use
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` in that separate Next.js frontend and keep
`CLERK_SECRET_KEY` server-only.

Local/test mode uses `AUTH_MODE=dev` and accepts `X-Dev-User` only when
`ENV=local` or `ENV=test`. Production refuses to start unless
`AUTH_MODE=clerk` is selected.

## Neon

Set `DATABASE_URL` to the pooled Neon PostgreSQL connection string. The
application creates a lazy psycopg pool with a five-second connection timeout,
small pool bounds, and one retry only for a psycopg operational connection
failure. `migrations/001_initial.sql` creates the jobs, symbols, edges,
audit, usage, and idempotency tables with ownership, retention, and cascade
constraints.

For integration tests, set `TEST_DATABASE_URL` to a separate database whose
name contains `test`; never point the integration suite at production. The
current local test run does not claim a live Neon connection because no test
database value is present in the process environment.

## Safe connection checklist

1. Rotate any credentials that have been pasted into chat or another public
   surface before using them.
2. Copy `.env.example` to an ignored local env file, or add the variables to
   the Vercel/Neon secret stores; do not add `.env` or `.env.*` to Git.
3. Run the unit suite with `CODESCRIBE_FAKE_LLM=1` and `AUTH_MODE=dev`.
4. With a disposable Neon test database, run `pytest tests/integration -q`
   after the job repository routes are enabled.
5. With a Clerk development instance, verify `/api/me` with a real browser
   session and check that a token for an unlisted origin is rejected.

The current repository contains the configuration, auth boundary, pool,
migrations, and deterministic local substitutes. Live Clerk verification and
Neon integration require the owner to provide the rotated values in the
deployment environment and, for Clerk, finish the origin configuration in the
Clerk dashboard.
