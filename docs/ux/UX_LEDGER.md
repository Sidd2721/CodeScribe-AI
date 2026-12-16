# CodeScribe AI — UX Overhaul Ledger

- **Current Phase**: `P8 (Complete — Dark Launch Ready)` (All L0–L9 verification gates and Backend Guardian PASS)
- **Active Branch / Tag**: `ux/redesign` branched from `pre-ux-v2` (`3c28f52cc94eb012ed9690437d9a829793f26ae6`)
- **Checkpoint 1 Decision**: Light mode = **Transit Atlas (Frame A)**, Dark mode = **Night Control Room (Frame B)**, Map stage = **Blueprint (Frame C)** technical drafting grid & zone coordinate ticks.

---

## 1. Decisions (with Reason)

| ID | Decision | Reason |
| :--- | :--- | :--- |
| **DEC-01** | Adopt `mode = OVERHAUL` with `precision-technical-workbench` visual language (5 dials: variance `4/10`, motion `3/10`, density `8/10`, assets `2/10`, brand `7/10`). | Current UI has 11 confirmed structural/visual defects (D1–D11) and fragments the mental model; a cohesive developer workbench preserves brand trust while fixing layout, contrast, and diagram ergonomics. |
| **DEC-02** | Keep all 28 Playwright `data-testid` / DOM selectors and `html[data-theme]` intact. | Existing 5/5 Playwright E2E tests and `public/TESTIDS.md` contract must remain green throughout the strangler rollout. |
| **DEC-03** | Self-host Inter & JetBrains Mono WOFF2 in `public/v2/fonts/` (with Devanagari fallback `"Noto Sans Devanagari"` in `--cs-font-sans`) rather than adding Google Fonts CDN. | `public/index.html:6` CSP sets `default-src 'self'` with no `font-src`; self-hosting satisfies D9 without weakening CSP. |
| **DEC-04** | Derive node `kind` and `name` on the client by joining `/graph` (`id, level, rank`) with `/tree` symbols. | Live `/api/jobs/<id>/graph` omits `kind` and `name` from `nodes[]` (unlike `public/mock/graph.json`), whereas `/tree` returns immediately with all symbols. |
| **DEC-05** | Keep high-frequency UI (`.nav-tab`, `#symbol-tree`, SVG pan/zoom, metrics tables) at `0ms` instant state changes; restrict motion to 5 gated surfaces. | Enforces Emil Kowalski's frequency gate (100+/day actions must never animate) and keeps diagram pan/zoom 1:1 responsive. |
| **DEC-06** | Preserve client-driven job polling (`POST /api/jobs/<id>/advance`) with clear progress telemetry (`done_degraded` awareness). | Backend is frozen and K1 proved jobs only advance on explicit client `POST /advance` calls. |
| **DEC-07** | Lock Checkpoint 1 synthesis: Transit Atlas (Light) + Night Control Room (Dark) + Blueprint map stage accents via two-layer `oklch` tokens (`tokens.json` <-> `public/v2/styles/tokens.css`). | Combines paper-like light legibility, low-fatigue slate dark mode, constant-L/C color-blind-safe transit lines, and technical drafting precision. |

---

## 2. Defaults Validated / Replaced / Rejected

*(Baseline defaults across specification Sections 14–25 and 27–31 audited during Phase 0)*

| Area / Section | Current Default | Verdict | Target / Replacement |
| :--- | :--- | :--- | :--- |
| **S14 — Entry / Analyze Screen** | Bare form (`#/`); all-blue CTAs; `"AST only"` jargon; 3-item nav | **Replaced** | Guided value framing + clear Quick (Offline/Private) vs Standard (AI + Verifier) contrast + single primary CTA hierarchy (D11). |
| **S15 — Workspace Grid & Landmarks** | `260px 1fr 400px`, dead `.workspace-pane-right`, nested `<main>` | **Replaced** | Single `<main id="app-main">`, responsive 3-pane / expandable diagram drawer, fix breakpoint selector (D1, D2, D10). |
| **S16 — Typography & Fonts** | `"Inter"` / `"JetBrains Mono"` named in CSS, 0 fonts loaded | **Replaced** | Load self-hosted WOFF2 faces in `public/fonts/` + tabular mono for technical IDs/metrics (D9). |
| **S17 — Color & Theme System** | Graphite & Ink tokens; Mermaid ignores `data-theme` | **Replaced** | Two-layer semantic tokens (`Light` / `Dark`) + dynamic Mermaid `themeVariables` re-render on theme toggle (D5). |
| **S18 — Diagram Controls & State** | Depth `1–5`, no `root` picker, tab switch destroys state | **Replaced** | Depth `1–6` (D3), root-symbol picker wired to `params.root` (D4), persistent diagram state across tabs (D7). |
| **S19 — Diagram Pan/Zoom & Node Hit** | Mouse-only pan, leaking `window` listeners, `[id*=...]` selector | **Replaced** | Pointer/wheel/keyboard pan-zoom with `AbortController`/cleanup (D6); exact node ID matching (D8). |
| **S20 — Security & Sanitization** | DOMPurify + Mermaid `securityLevel: 'strict'` + `textContent` | **Validated** | Keep strict sanitization, zero inline handlers; reduce inline `style="..."` attributes in favor of CSS classes. |
| **S21 — Job Pipeline & Progress** | 6-stage `progress.js` driving `POST /advance` | **Validated** | Keep client-driven loop + `visibilityState` awareness; surface `done_degraded` & fallback counts clearly. |
| **S22 — Symbol Detail & Evidence** | `docPanel.js` (summary, params, returns, AST evidence, grounding) | **Validated** | Keep progressive disclosure & grounding badges; refine table/code-block visual hierarchy (Stripe/Python Tutor pattern). |
| **S23 — Insights & Graph Metrics** | `insights.js` (centrality, cycles, entry points, coverage) | **Validated** | Keep metrics; add Beck-inspired topological clarity and direct jump-to-symbol/diagram links. |
| **S24 — History, Account & Status** | `history.js`, `account.js`, `status.js`, `/api/me` | **Validated** | Keep ownership/erasure flows and Vercel-style monospace operational telemetry. |
| **S25 — Mock Mode & Fixtures** | `public/mock/*.json` (`?mock=1`) | **Replaced (Partial)** | Reconcile mock `graph.json` & `job_done.json` drift against live `/graph` and `/analyze` schemas. |
| **S27–S31 — Motion, Contrast, Perf, Rollout** | Ad-hoc transitions, no reduced-motion audit, no strangler flag | **Replaced** | 5-surface gated motion spec + `prefers-reduced-motion`; WCAG AA contrast; `?ui=v2` / `public/ui-flags.json` strangler flag. |

---

## 3. Verified vs Unverified Facts

### Verified
- Backend baseline: `3c28f52`, OpenAPI SHA-256 `4022914151AB71C591324B48CA016284DD31365697B4D1EB71C1ECE0C4280489`, all unit/contract/property/eval/Playwright/lint/typecheck/Spectral/Schemathesis gates pass.
- Jobs are 100% client-driven (`POST /api/jobs/<id>/advance`); `tree` and `graph` return `200` before completion.
- `level` semantics: callers sit above callees (`level 0` = leaf); cycles share `level: 0`.
- `graph.nodes[]` returns only `id, level, rank`; `/api/me` is the identity endpoint (`/api/identity` is 404).
- 600-node synthetic repo max payload is `1.04 MB` raw / `86.8 KB` gzip (under 3.0 MB / 4.5 MB limits).
- All 11 defects (D1–D11) confirmed with source lines and live Chromium measurements.
- `public/ui-flags.json` and `?ui=v2` do not exist yet in `public/`.

### Unverified
- `TEST_DATABASE_URL` Postgres integration (`test_postgres_store.py` skipped without DB URL).
- `tests/security/test_auth.py` on Python 3.11+ with project dependencies installed (Py 3.10.11 lacks `datetime.UTC`).
- Live Clerk production/staging sign-in flow (audited in `AUTH_MODE=dev` locally).

---

## 4. File Map (Phase 0 Artifacts)

| Artifact | Purpose |
| :--- | :--- |
| [DESIGN.md](file:///C:/Users/avadu/CodeScribe-AI/DESIGN.md) | Locked Phase 2 design system & rules (Transit Atlas + Night Control Room + Blueprint) |
| [.tastemaker/style-lock.md](file:///C:/Users/avadu/CodeScribe-AI/.tastemaker/style-lock.md) | Machine/human-readable Tastemaker color, type & spacing lock |
| [tokens.json](file:///C:/Users/avadu/CodeScribe-AI/tokens.json) | Two-layer `oklch` token definitions + color-blind-safe line pairings |
| [public/v2/styles/tokens.css](file:///C:/Users/avadu/CodeScribe-AI/public/v2/styles/tokens.css) | CSS custom properties (`light`, `dark`, `prefers-color-scheme`, `prefers-reduced-motion`) |
| [public/v2/copy/strings.js](file:///C:/Users/avadu/CodeScribe-AI/public/v2/copy/strings.js) | Section 21 Copy Bank (Home, Modes, Errors, 9 Glossary terms, Empty States) |
| [ia.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/ia.md) | 14-route Information Architecture, nav, Level toggle, Command Palette, Glossary |
| [representations.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/representations.md) | R1–R15 representation catalogue mapped to data, level, motion, and routes |
| [motion-spec.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/motion-spec.md) | S1–S10 choreography, leader/follower, reduced-motion, and `remove-animations` audit |
| [release-report.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/release-report.md) | Dark-launch release readiness report and L0–L9 evidence index |
| [00-discovery.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/00-discovery.md) | Consolidated Phase 0 discovery report |
| [UX_LEDGER.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/UX_LEDGER.md) | Living phase ledger, decisions, defaults, and open questions |
| [backend-baseline.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/backend-baseline.md) | Backend gates, endpoint headers, mock diffs, UNVERIFIED resolutions |
| [wiring-inventory.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/wiring-inventory.md) | `public/` inventory, API/Clerk/storage/DOM contracts, D1–D11 evidence |
| [reference-board.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/reference-board.md) | 6 external references (R1–R15), originality check, P0 problem framing & motion audit |
| [credits.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/credits.md) | Phase 0 skill stack commits/licenses and CDN library inventory |

---

## 5. Open Questions

1. **Strangler Flag Scope**: Should `?ui=v2` / `public/ui-flags.json` gate the entire SPA shell (`app.css` + views) or individual Phase 1+ components?
2. **CDN SRI & Mermaid Theme**: Should Phase 1 add SRI `integrity` hashes to jsDelivr `<script defer>` tags in `public/index.html`, and should Mermaid diagrams support a full-screen/expanded modal in addition to a wider right/split pane?
3. **Mock Fixture Sync**: Should `public/mock/graph.json` and `public/mock/job_done.json` be updated in Phase 1 to match the live API response shapes (`stats`, `nodes[]` without `kind`/`name`)?
