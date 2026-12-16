# CodeScribe AI — Architecture (C4)

## 1. System Context (C4 Level 1)
```mermaid
flowchart LR
  user["Developer / User"] -->|"HTTPS (UI + API)"| cs["CodeScribe AI (Vercel + Flask)"]
  cs -->|"Verify session JWTs (JWKS / PEM)"| clerk["Clerk Auth"]
  cs -->|"Read/Write jobs, symbols, cache, quotas"| neon["Neon Postgres"]
  cs -->|"Download public repo zipballs (HTTPS)"| gh["GitHub"]
  cs -->|"Constrained JSON prompts (Standard mode)"| llm["LLM Providers (Gemini, Groq, Cerebras, OpenRouter)"]
```

## 2. Container Diagram (C4 Level 2)
```mermaid
flowchart TD
  browser["Browser SPA (public/index.html, vanilla ES modules)"]
  cdn["Vercel Edge CDN (public/)"]
  api["Flask Serverless Function (api/index.py -> app:create_app)"]
  db["Neon Pooled Postgres (app/db.py)"]

  browser -->|"Static assets"| cdn
  browser -->|"JSON + Bearer JWT (/api/*)"| api
  api -->|"psycopg3 pooled SQL"| db
```

## 3. Component Diagram (C4 Level 3)
```mermaid
flowchart LR
  routes["app/routes.py & app/auth/routes.py"]
  auth["app/auth/ (Clerk PEM/JWKS)"]
  sec["app/security/ (redaction, URL, zip, wrap)"]
  ing["app/ingest/ (paste, zip, github)"]
  ana["app/analysis/ (AST + networkx graph)"]
  llm["app/llm/ (router, prompts, verifier)"]
  ren["app/render/ (offline docs, Mermaid, export)"]
  db["app/db.py & app/quota.py"]

  routes --> auth
  routes --> sec
  routes --> ing
  routes --> ana
  routes --> llm
  routes --> ren
  routes --> db
```

## Enforced Module Boundaries (`.importlinter`)
- `app.analysis` and `app.render` MUST NOT import `flask`, `psycopg`, `httpx`, or `app.db`.
- `app.security` MUST NOT import `app.db`.
- `app.llm` MUST NOT import `flask`.
