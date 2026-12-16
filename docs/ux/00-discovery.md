# Phase 0 Discovery Report — CodeScribe AI UX Overhaul

- **Active Repository**: `C:\Users\avadu\CodeScribe-AI` (`https://github.com/Sidd2721/CodeScribe-AI.git`)
- **Baseline Commit**: `3c28f52cc94eb012ed9690437d9a829793f26ae6` (`main`, tagged `pre-ux-v2`, branched `ux/redesign`)
- **OpenAPI Spec SHA-256** (`docs/openapi.yaml`): `4022914151AB71C591324B48CA016284DD31365697B4D1EB71C1ECE0C4280489`
- **Source Reports Consolidated**: [backend-baseline.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/backend-baseline.md), [wiring-inventory.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/wiring-inventory.md), [reference-board.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/reference-board.md), [credits.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/credits.md)

---

## 1. Environment & Skill Stack Loaded

- **Runtime**: Node.js `v26.5.1` (`npx skills@latest --help` exit 0); Python `3.10.11` (`.venv`) and `3.14.2` (`py -3`); Pillow `13.0.0` (`PIL`) available.
- **Skill Stack (7 GitHub repositories, all MIT-licensed)**: None were locally installed in `.agents/skills` or `~/.agents/skills`; metadata, file trees, and key `SKILL.md` / `README.md` documents were fetched directly from GitHub (`2026-12-16`) and recorded in [credits.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/credits.md):
  - `emilkowalski/skills` (`2f93ed7588b9`): read `find-animation-opportunities/SKILL.md` (full) and `emil-design-eng/SKILL.md`
  - `ConardLi/garden-skills` (`bd5d426380cf`): read `web-design-engineer/SKILL.md` (Design Read & 5 dials)
  - `elayadesign/ai-design-skills` (`456d9e0d3e2d`): read `figma-designer/SKILL.md`
  - `MengTo/Skills` (`30252786b117`): read `audit-reference-originality/SKILL.md` and `no-ai-design-slop/SKILL.md`
  - `jakubkrehel/skills` (`f8457b0f6c78`): read `better-interface/SKILL.md` (full)
  - `codeswithroh/tastemaker` (`e94338dcfcbe`): read `tastemaker/SKILL.md` (verified `generate_palette.py`, `check_contrast.py`, `anti_slop_scan.py`, `audit_motion.py`)
  - `Owl-Listener/designer-skills` (`42241ae6e1f7`): read `ux-strategy/README.md` (full, `/frame-problem`)

---

## 2. Backend Baseline & Resolved UNVERIFIED Items (VERIFIED)

All baseline quality gates pass on `3c28f52` (Unit 68/68, Contract 3/3, Property 6/6, Eval 1/1, Integration 19/20 with 1 skipped for unset `TEST_DATABASE_URL`, Security 97/97 excl. `test_auth.py` on Py 3.10 `datetime.UTC`, Playwright E2E 5/5, Ruff/Mypy/Import-Linter/Spectral exit 0, Schemathesis 17/17, Secret scan 0 hits).

1. **Diagram depth range**: `docs/openapi.yaml` specifies `minimum: 0` with no `maximum`; `app/routes.py:421` parses `depth` with no upper/lower bound and `app/render/mermaid.py` clamps `max(0, depth)`. Live tests on `depth=-1..10` all returned `200 OK`. UI should support the documented `1–6` range (fixing D3's `1–5` cap).
2. **Tree/graph readability before completion**: `GET /api/jobs/<id>/tree` and `GET /api/jobs/<id>/graph` both return `200 OK` immediately after `POST /api/analyze` (`status: "planned"`, `progress: 0/12`), before any `/advance` call.
3. **Real `graph` fields vs `public/mock/graph.json`**: Real `/graph` exposes `cycles`, `dead_code_candidates`, `docstring_coverage`, `edges`, `levels`, `nodes`, `pagerank`. Crucially, real `graph.nodes[]` returns **only `id`, `level`, `rank`** (omitting `kind` and `name` present in `public/mock/graph.json`). Real `/analyze` also returns `stats` (omitted in `public/mock/job_done.json`).
4. **K1 Test (Client-driven jobs)**: Confirmed **100% client-driven**. Without `POST /api/jobs/<id>/advance`, a `standard` job remained `status: "planned"`, `0/12` after `3.0s` (6 poll intervals); a single `/advance` completed it (`12/12`, `done: true`).
5. **Layering (`level` semantics)**: Callers sit **above** callees (`entry` = `level 2` -> `middle` = `level 1` -> `leaf` = `level 0`). Non-cyclic `calls` edges go strictly downward (`source_level > target_level`); cycle edges share `level: 0` (`source_level == target_level`).
6. **600-node synthetic payload size**: Largest response is `export?format=json` at **1,090,919 B (1.04 MB) raw / 88,935 B (86.8 KB) gzip** (`graph` is 133 KB raw / 12 KB gzip). Well under the 3.0 MB warning line and 4.5 MB Vercel limit.
7. **`/api/me` vs `/api/identity`**: `/api/identity` returns `404`; the live endpoint is `GET /api/me` (`Cache-Control: no-store`).

---

## 3. Defect Reproduction Summary (D1–D11 — All 11 CONFIRMED)

Reproduced in headless Chromium against local Flask (`127.0.0.1:5056`) in [wiring-inventory.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/wiring-inventory.md):

| ID | Summary | Source & Runtime Evidence |
| :--- | :--- | :--- |
| **D1** | Diagrams in 400px column / 380px box | `app.css:640` (`400px`), `diagram.js:79` (`height:380px`) -> `366px × 380px` viewport at `1280x800`. |
| **D2** | 769–1120px drops to 240px; dead `.workspace-pane-right` | `app.css:726-733` vs `workspace.js:74` (`.workspace-pane` only) -> `240px` width at `960x800`. |
| **D3** | Depth control capped at 1–5 vs documented 1–6 | `diagram.js:55,162` (`max: '5'`, `Math.min(5, ...)`). |
| **D4** | No root-symbol picker despite `api.js` `root` support | `api.js:284` supports `params.root`, but `diagram.js:120` never passes or renders a root input. |
| **D5** | Diagram colors fixed; ignore light/dark toggle | `diagram.js:3-14` (`mermaidInitialized` blocks re-init); SVG fill stays `rgb(211, 211, 211)` on theme toggle. |
| **D6** | Pan is mouse-only; window listeners leak on tab reopen | `diagram.js:170-186` adds `window` `mousemove`/`mouseup` without cleanup (`2 -> 3` listeners on reopen). |
| **D7** | Switching tabs rebuilds diagram, losing zoom/type | `workspace.js:130-135` recreates diagram component on click; `callflow` + `115%` resets to `architecture` + `100%`. |
| **D8** | Clickable nodes matched by partial `[id*=...]` | `diagram.js:102` uses substring `[id*="${CSS.escape(nodeKey)}"]` against Mermaid IDs. |
| **D9** | Inter / JetBrains Mono named, never loaded | `app.css:28-29` names both; `index.html` loads neither (`document.fonts.size === 0`). |
| **D10** | `<main>` nested inside `<main>` | `index.html:131` (`<main id="app-main">`) wraps `workspace.js:73` (`<main class="workspace-pane">`). |
| **D11** | Bare form entry; all-blue CTAs; "AST only" jargon; 3 nav items | `analyze.js:73-250`; Sign in / Quick / Submit all `rgb(96, 165, 250)`; `navCount=3`. |

---

## 4. Design Reads, Reference Board & Motion Audit

- **6 External References** (via `search_web`; Firecrawl unavailable): Python Tutor, Linear, Vercel Dashboard, Stripe Docs, Observable/D3 Gallery, and Harry Beck's London Underground Map — mapped to representations **R1–R15** in [reference-board.md](file:///C:/Users/avadu/CodeScribe-AI/docs/ux/reference-board.md). Originality check: **Low risk / Clear** across all 6 (structural grammar only; zero brand/copy/asset reuse).
- **Problem Framing & 5 Dials (`mode = OVERHAUL`)**: Precision-technical-workbench (`visual-variance: 4/10`, `motion-intensity: 3/10`, `information-density: 8/10`, `asset-dependence: 2/10`, `brand-fidelity: 7/10`).
- **Motion Audit (`find-animation-opportunities`, READ-ONLY)**: 5 surviving animations (banner enter/exit via `@starting-style`, linear progress bar fill, `scale(0.97)` `:active` press, destructive erase modal, source-tab opacity swap) with `--ease-out` and `prefers-reduced-motion` compliance. High-frequency nav/tree/code/diagram/metrics surfaces explicitly un-animated.

---

## 5. Strangler Rollout (`public/ui-flags.json` / `?ui=v2`) & `vercel.json` / CSP Findings

- **Strangler Rollout**: Neither `public/ui-flags.json` nor `?ui=v2` currently exists in `public/`. Phase 1+ can safely introduce `public/ui-flags.json` + `?ui=v2` URL override inside `public/` without touching backend routes or breaking existing Playwright selectors.
- **`vercel.json` & Headers**: `vercel.json` sets `regions: ["iad1"]` and rewrites `/api/(.*)` -> `api/index.py` and `/(.*)` -> `public/` with **no static `headers` block**. Flask emits `CSP` on `/api/*` (`default-src 'self'`), while `public/index.html:6` enforces the SPA `<meta http-equiv="Content-Security-Policy">` (`default-src 'self'`, `style-src 'self' 'unsafe-inline'`, jsDelivr + Clerk origins).
- **Font Loading Implication (D9)**: Because `public/index.html:6` sets `default-src 'self'` with no `font-src` override, loading Inter / JetBrains Mono via self-hosted WOFF2 files in `public/fonts/` will work cleanly under the existing CSP without adding external font CDN origins.
