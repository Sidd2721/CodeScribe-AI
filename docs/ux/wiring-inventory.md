# CodeScribe AI — Phase 0 UI Wiring Inventory & Defect Audit

> **Scope & Grounding:** Read-only Phase 0 audit against `C:\Users\avadu\CodeScribe-AI` (`main` @ `3c28f52cc94eb012ed9690437d9a829793f26ae6`). Runtime measurements captured against local Flask (`py -3 -m flask --app api.index run --port 5056`, `ENV=local`, `AUTH_MODE=dev`, `CODESCRIBE_FAKE_LLM=1`) in headless Chromium via Playwright.

---

## 1. `public/` File Inventory & Report Reconciliation

`docs/PROJECT_REPORT.md` describes `public/` at a high level as *"the vanilla frontend"* using *"vanilla HTML/CSS/ES modules, Mermaid, DOMPurify"* and ClerkJS (`docs/PROJECT_REPORT.md:64,70-71,101-102`). Below is the complete, actual file inventory of `public/` (39 files total):

### Shell, Docs & Styles
- `public/index.html` (7,041 B) — SPA shell, CSP `<meta>`, CDN `<script defer>` tags, header/nav, status banners, `<main id="app-main">`.
- `public/css/app.css` (14,709 B) — Graphite & Ink design tokens (`--bg-0`..`--bg-3`, `--accent`, etc.), light theme overrides, layout, components, highlight.js token rules, responsive breakpoints.
- `public/LIBS.md` (1,659 B) — Pinned CDN library inventory (`marked@18.4.0`, `dompurify@3.5.1`, `mermaid@12.4.1`, `highlight.js@11.11.1`, Clerk JS).
- `public/TESTIDS.md` (3,225 B) — Specification of 28 `data-testid` attributes.

### Core JS Modules (`public/js/`)
- `public/js/app.js` (4,937 B) — Bootstrap (`bootstrap()`), shell control wiring (`wireShellControls()`), header/banner state sync (`syncHeaderAndBanners()`), `ui` helper (`showError`, `clearError`, `showSlowNotice`, `setUnreachable`).
- `public/js/api.js` (10,538 B) — `ApiError` class, `request()` wrapper, `buildHeaders()`, `loadMock()`, `mockError()`, and `api` client object (16 endpoint methods).
- `public/js/auth.js` (7,036 B) — ClerkJS v6 dynamic loader (`loadClerkSdk`, `injectScript`), `initAuth()`, `getAuthToken()`, `getDevUser()`, `openSignIn()`, `signOut()`.
- `public/js/router.js` (4,138 B) — Hash-based SPA router (`#/` -> `analyze`, `#/job/:id` & `#/job/:id/s/:symbolId` -> `workspace`, `#/history`, `#/status`, `#/account`).
- `public/js/state.js` (1,595 B) — Reactive singleton `store` (`theme`, `mock`, `scenario`, `config`, `user`, `error`, `unreachable`, `slowRequest`), `getState()`, `setState()`, `subscribe()`, `setTheme()`, `toggleTheme()`.

### Views (`public/js/views/`)
- `public/js/views/analyze.js` (18,994 B) — Home route (`#/`); paste/GitHub/zip tabs, Quick vs AI mode, sample loader, inline validation & submit.
- `public/js/views/workspace.js` (8,351 B) — Job workspace (`#/job/:id`); embeds `mountProgress`, 3-pane grid (`treePane`, `docPane`, `rightPane` with Diagrams/Insights/Export tabs).
- `public/js/views/progress.js` (8,688 B) — 6-stage pipeline progress panel with visibility-aware polling and `advanceJob` calls.
- `public/js/views/history.js` (5,205 B) — Paginated job history list (`#/history`).
- `public/js/views/status.js` (3,786 B) — System & provider status view (`#/status`).
- `public/js/views/account.js` (5,788 B) — Account, quota, data export & erasure (`#/account`).

### Components (`public/js/components/`)
- `public/js/components/tree.js` (8,901 B) — Left-pane ARIA `tree` / `treeitem` explorer.
- `public/js/components/docPanel.js` (15,714 B) — Center-pane symbol documentation, evidence strip, grounding badge, usage examples (`hljs`), caller/callee chips.
- `public/js/components/diagram.js` (8,296 B) — Right-pane Mermaid diagram viewer (type, depth 1-5, zoom/pan, copy source, download SVG, click-to-open).
- `public/js/components/insights.js` (7,190 B) — Right-pane graph insights, hotspots, cycles, entry points.
- `public/js/components/exportPanel.js` (4,446 B) — Right-pane Markdown/JSON export and job deletion.

### Legacy (`public/legacy/`) & Mock (`public/mock/`) & Vendor (`public/vendor/`)
- `public/legacy/`: `index.html` (891 B), `script.js` (596 B, calls legacy `POST /generate`), `style.css` (870 B).
- `public/mock/` (15 JSON fixtures): `config.json`, `diagram_architecture.json`, `diagram_callflow.json`, `diagram_class.json`, `errors.json`, `graph.json`, `history.json`, `insights.json`, `job_degraded.json`, `job_done.json`, `job_planned.json`, `me.json`, `overview.json`, `status.json`, `symbols.json`, `tree.json` (16 files total).
- `public/vendor/`: **Does not exist** — all third-party libraries (`marked`, `dompurify`, `mermaid`, `highlight.js`, `@clerk/clerk-js`, `@clerk/ui`) are loaded from external CDNs rather than vendored locally. (Note: `public/LIBS.md:14` documents `@clerk/clerk-js@5`, whereas `public/js/auth.js:57-58` actually loads `@clerk/ui@1` + `@clerk/clerk-js@6`.)

---

## 2. API Calls, Headers, Clerk, Storage, Globals & Playwright Selectors

### 2.1 `fetch()` & API Call Sites
All active SPA network calls go through `request()` in `public/js/api.js:85`:
- `public/js/api.js:85` — `fetch(path, { ...fetchOpts, headers })`
- `public/js/api.js:142` — `fetch(\`./mock/${name}.json\`)` (mock mode only)
- `public/legacy/script.js:9` — `fetch("/generate", ...)` (legacy static page, unused by SPA)

Endpoints called by `api` (`public/js/api.js:175-353`):
| Method | Endpoint | File:Line | Notes |
| --- | --- | --- | --- |
| `getConfig()` | `GET /api/config` | `api.js:178` | Returns `auth_mode`, `clerk_publishable_key`, `limits`, `ai_enabled` |
| `getMe()` | `GET /api/me` | `api.js:183` | User identity & quota |
| `analyze(payload)` | `POST /api/analyze` | `api.js:202` | JSON body + `Idempotency-Key` |
| `analyzeZip(formData)` | `POST /api/analyze` | `api.js:213` | Multipart `FormData` + `Idempotency-Key` |
| `advanceJob(id)` | `POST /api/jobs/${id}/advance` | `api.js:230` | Drives pipeline step |
| `getJob(id)` | `GET /api/jobs/${id}` | `api.js:241` | Job status & counters |
| `getTree(id)` | `GET /api/jobs/${id}/tree` | `api.js:251` | Symbol tree |
| `getSymbol(id, symbolId)` | `GET /api/jobs/${id}/symbols/${symbolId}` | `api.js:263` | Symbol documentation |
| `getGraph(id)` | `GET /api/jobs/${id}/graph` | `api.js:271` | Dependency graph |
| `getDiagram(id, params)` | `GET /api/jobs/${id}/diagram?type=&root=&depth=` | `api.js:286` | Supports `type`, `root`, `depth` |
| `getInsights(id)` | `GET /api/jobs/${id}/insights` | `api.js:291` | Hotspots, cycles, entry points |
| `getOverview(id)` | `GET /api/jobs/${id}/overview` | `api.js:296` | Repo overview |
| `exportJob(id, format)` | `GET /api/jobs/${id}/export?format=` | `api.js:308` | Returns raw `Response` -> `Blob` |
| `deleteJob(id)` | `DELETE /api/jobs/${id}` | `api.js:324` | Deletes job |
| `listJobs(cursor)` | `GET /api/jobs?limit=20&cursor=` | `api.js:334` | Paginated history |
| `getStatus()` | `GET /api/status` | `api.js:339` | Health & provider status |
| `exportMyData()` | `GET /api/me/export` | `api.js:346` | User data export |
| `eraseMyData()` | `DELETE /api/me/data` | `api.js:351` | User data erasure |

### 2.2 Custom & Auth Headers (`public/js/api.js`)
- `Content-Type: application/json` (`api.js:60`, omitted for multipart uploads)
- `Authorization: Bearer <token>` (`api.js:65`, from `getAuthToken()` -> `clerkInstance.session.getToken()`)
- `X-Dev-User: <devUser>` (`api.js:72`, when `auth_mode === 'dev'` and `codescribe_dev_user` is set)
- `Idempotency-Key: <uuid>` (`api.js:204,216`, generated via `makeIdempotencyKey()`)
- Response headers read: `Retry-After` (`api.js:102`), `X-Request-ID` (`api.js:111`), `Content-Disposition` (`api.js:312`), `Content-Type` (`api.js:318`).

### 2.3 Clerk SDK Call Sites (`public/js/auth.js`)
- `decodeFrontendApiDomain(publishableKey)` (`auth.js:7-21`) — base64-decodes FAPI domain from `clerk_publishable_key`.
- `loadClerkSdk(publishableKey)` (`auth.js:38-67`) — injects `https://${domain}/npm/@clerk/ui@1/dist/ui.browser.js` and `https://${domain}/npm/@clerk/clerk-js@6/dist/clerk.browser.js` with `data-clerk-publishable-key`.
- `new clerkOrCtor(publishableKey)` + `clerk.load(loadOpts)` (`auth.js:154-161`) — passes `window.__internal_ClerkUICtor` if present.
- `clerk.user` (`auth.js:70`) — reads `id`, `primaryEmailAddress.emailAddress`, `fullName`, `username`.
- `clerk.addListener(() => syncClerkUser(clerk))` (`auth.js:164`).
- `clerkInstance.session.getToken()` (`auth.js:194-196`).
- `clerkInstance.openSignIn()` (`auth.js:230-231`).
- `clerkInstance.signOut()` (`auth.js:256-257`).

### 2.4 `localStorage` / `sessionStorage` Keys
- `sessionStorage`: **None** (0 occurrences in `public/`).
- `localStorage`:
  1. `codescribe_theme` (`public/js/state.js:1,7,45`) — `'dark'` or `'light'`.
  2. `codescribe_dev_user` (`public/js/auth.js:3,131,186,219,246`) — dev-mode `X-Dev-User` identifier.

### 2.5 `window.*` / Global Uses
- Libraries: `window.mermaid` (`diagram.js:6,8,134,137`), `window.DOMPurify` (`diagram.js:138-139`, `docPanel.js:18,20`), `window.marked` (`docPanel.js:18-19`), `window.hljs` (`docPanel.js:294-295`), `window.Clerk` (`auth.js:39,47,52,63,66`), `window.__internal_ClerkUICtor` (`auth.js:158-159`).
- Browser APIs: `window.localStorage`, `window.location.search` / `window.location.hash`, `window.history.replaceState`, `window.setTimeout` / `window.clearTimeout`, `window.crypto?.randomUUID`, `window.prompt` (`auth.js:215`), `window.addEventListener('hashchange' | 'mousemove' | 'mouseup')`.

### 2.6 DOM IDs & Selectors Required by the 5 Existing Playwright Tests
From `tests/e2e/test_browser_smoke.py` (2 tests) and `tests/e2e/test_smoke_ui.py` (3 tests):

| Selector / `data-testid` / ID | Used In |
| --- | --- |
| `html[data-theme]` | `test_smoke_ui.py:92,94` |
| `#user-label` | `test_browser_smoke.py:90` |
| `data-testid="theme-toggle"` | `test_smoke_ui.py:43,93` |
| `data-testid="signin-button"` | `test_smoke_ui.py:43` |
| `data-testid="user-menu"` | `test_smoke_ui.py:43` |
| `data-testid="error-banner"` | `test_smoke_ui.py:43,151` |
| `data-testid="retry-button"` | `test_smoke_ui.py:43` |
| `data-testid="analyze-tab-paste"` | `test_smoke_ui.py:102` |
| `data-testid="analyze-tab-github"` | `test_smoke_ui.py:98` |
| `data-testid="analyze-tab-zip"` | `test_smoke_ui.py:100` |
| `data-testid="analyze-input-code"` | `test_browser_smoke.py:57,94`, `test_smoke_ui.py:107,145` |
| `data-testid="analyze-input-url"` | `test_smoke_ui.py:99` |
| `data-testid="analyze-input-file"` | `test_smoke_ui.py:101` |
| `data-testid="analyze-mode-quick"` | `test_browser_smoke.py:56`, `test_smoke_ui.py:105` |
| `data-testid="analyze-mode-standard"` | `test_browser_smoke.py:93`, `test_smoke_ui.py:106` |
| `data-testid="analyze-submit"` | `test_browser_smoke.py:60,97`, `test_smoke_ui.py:110,146` |
| `data-testid="tree-root"` | `test_browser_smoke.py:62,99`, `test_smoke_ui.py:113` |
| `[data-testid="tree-root"] [role="treeitem"]:not([aria-expanded])` | `test_browser_smoke.py:64,101`, `test_smoke_ui.py:118` |
| `data-testid="doc-panel"` | `test_browser_smoke.py:63,100`, `test_smoke_ui.py:114` |
| `data-testid="doc-summary"` | `test_smoke_ui.py:115` |
| `data-testid="doc-evidence"` | `test_smoke_ui.py:116` |
| `data-testid="grounding-badge"` | `test_browser_smoke.py:65,102`, `test_smoke_ui.py:119,120` |
| `data-testid="tab-diagrams"` | `test_browser_smoke.py:67`, `test_smoke_ui.py:123` |
| `data-testid="tab-insights"` | `test_smoke_ui.py:126` |
| `data-testid="tab-export"` | `test_browser_smoke.py:70`, `test_smoke_ui.py:127` |
| `data-testid="diagram-canvas"` | `test_browser_smoke.py:68`, `test_smoke_ui.py:124` |
| `data-testid="export-md"` | `test_browser_smoke.py:71`, `test_smoke_ui.py:128` |
| `data-testid="export-json"` | `test_browser_smoke.py:72`, `test_smoke_ui.py:129` |

---

## 3. Security Posture in `public/`

1. **Text escaping**: Views and components construct DOM nodes via `document.createElement` + `textContent` (no `outerHTML` or `insertAdjacentHTML` anywhere in `public/`).
2. **`innerHTML` & `DOMPurify` usage** (only 2 `innerHTML` sinks in `public/`):
   - `public/js/components/docPanel.js:18-20`: Parses Markdown with `window.marked.parse(raw, { breaks: true })` and sanitizes via `window.DOMPurify.sanitize(parsed)` before assigning `targetEl.innerHTML`. (Falls back to `textContent` if `marked`/`DOMPurify` are absent.)
   - `public/js/components/diagram.js:138-140`: Sanitizes Mermaid SVG via `window.DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'] })` before assigning `canvas.innerHTML`. Note: if `window.DOMPurify` is missing, `diagram.js:140` falls back to raw `svg`.
3. **Mermaid strict mode**: `public/js/components/diagram.js:8-12` initializes Mermaid with `startOnLoad: false, securityLevel: 'strict'`.
4. **Inline event handlers**: **None** (`on(click|change|input|submit|load|error)=` returned 0 matches in `public/`).
5. **External origins & CSP (`public/index.html:6,10-13`, `public/js/auth.js:57-58`)**:
   - `cdn.jsdelivr.net` for `marked@18.4.0`, `dompurify@3.5.1`, `mermaid@12.4.1`, `@highlightjs/cdn-assets@11.11.1` (no SRI `integrity` attributes on `<script defer>` tags).
   - Clerk FAPI domain (`https://${domain}/npm/@clerk/ui@1/dist/ui.browser.js`, `.../npm/@clerk/clerk-js@6/dist/clerk.browser.js`), `https://*.clerk.accounts.dev`, `https://challenges.cloudflare.com`, `https://*.protect.clerk.com`, `https://clerk-telemetry.com`, `https://img.clerk.com`.
   - CSP `style-src 'self' 'unsafe-inline'` is required because components set inline `style` attributes and Mermaid injects inline `<style>` in SVGs.
6. **Inline `style` attributes**: Widely used via `el(..., { style: '...' })` across `diagram.js`, `docPanel.js`, `exportPanel.js`, `insights.js`, `tree.js`, `analyze.js`, `workspace.js`, `progress.js`, `history.js`, `status.js` (e.g., `diagram.js:41,79,83,87`, `workspace.js:37,41,43,77,98`).

---

## 4. Defect Reproduction Table (D1–D11)

| ID | Defect | Status | Source Evidence (`file:line`) | Live Runtime Evidence (`127.0.0.1:5056` Chromium) |
| --- | --- | --- | --- | --- |
| **D1** | Diagrams in a 400px column / 380px box | **CONFIRMED** | `public/css/app.css:640` (`grid-template-columns: 260px minmax(0, 1fr) 400px`); `public/js/components/diagram.js:79` (`height:380px`) | At `1280x800`: computed `gridTemplateColumns` = `"260px 540px 400px"`, `rightPaneWidth` = `400`, diagram viewport = `366px × 380px`. |
| **D2** | 769–1120px column drops to 240px; dead `workspace-pane-right` selector | **CONFIRMED** | `public/css/app.css:726-733` targets `.workspace-pane-right`, but `public/js/views/workspace.js:74` sets `className: 'workspace-pane'` only | At `960x800`: `gridTemplateColumns` = `"240px 656px"`, `document.querySelector('.workspace-pane-right')` = `null`, `rightPaneRect.width` = `240` (at `x: 24, y: 899`). |
| **D3** | Depth control 1–5 vs documented 1–6 | **CONFIRMED** | `public/js/components/diagram.js:55` (`max: '5'`) and `diagram.js:162` (`Math.min(5, ...)`) | DOM `input[type="number"]` has `min="1"`, `max="5"`, `value="2"`. |
| **D4** | No root-symbol picker though client supports `root` | **CONFIRMED** | `public/js/api.js:284` (`if (params.root) qs.set('root', params.root)`), but `public/js/components/diagram.js:120` only passes `{ type: activeType, depth }` | Right pane has only 1 `<select aria-label="Diagram type">` and 1 depth `<input>`; `hasRootInput` = `false`. |
| **D5** | Diagram colours fixed; ignore light/dark | **CONFIRMED** | `public/js/components/diagram.js:3-14` (`mermaidInitialized` prevents re-init; uses static `'default'`/`'dark'` with no `themeVariables` or theme-change listener) | Toggling `data-theme` from `"dark"` to `"light"` leaves SVG unchanged: `firstShapeFill` = `"rgb(211, 211, 211)"` before and after. |
| **D6** | Pan is mouse-only; drag listeners pile up on tab reopen | **CONFIRMED** | `public/js/components/diagram.js:170-186` binds `mousedown` + `window.addEventListener('mousemove'\|'mouseup')` with no touch/pointer/keyboard pan and no `removeEventListener` | Switching Diagrams -> Insights -> Diagrams increments `window` listener registrations: `mousemove` `2 -> 3`, `mouseup` `2 -> 3`. |
| **D7** | Switching tabs rebuilds diagram, losing zoom/type | **CONFIRMED** | `public/js/views/workspace.js:130-135` calls `createDiagramComponent(rightBody, ...)` on every `tabDiagrams` click, resetting `activeType`, `depth`, `scale`, `panX`, `panY` | Before tab switch: `type="callflow"`, `zoomText="115%"`, `transform="translate(0px, 0px) scale(1.15)"`. After Insights -> Diagrams: `type="architecture"`, `zoomText="100%"`, `transform=""`. |
| **D8** | Clickable nodes matched by partial ID | **CONFIRMED** | `public/js/components/diagram.js:102` (`svg.querySelectorAll(\`[id*="${CSS.escape(nodeKey)}"]\`)`) | Uses substring `[id*=...]` selector against Mermaid-generated IDs (e.g. `mmd_...-flowchart-n1-0`, `mmd_...-L_n2_n1_0`). |
| **D9** | Inter / JetBrains Mono named, never loaded | **CONFIRMED** | `public/css/app.css:28-29` names `"Inter"` and `"JetBrains Mono"`, but `public/index.html` has no `@font-face` or font `<link>` | `document.fonts.size` = `0`, `loadedFamilies` = `[]` (no webfont faces loaded in `document.fonts`). |
| **D10** | `<main>` nested in another `<main>` | **CONFIRMED** | `public/index.html:131` (`<main id="app-main">`) wraps `public/js/views/workspace.js:73` (`el('main', { className: 'workspace-pane', 'aria-label': 'Symbol documentation' })`) | `document.querySelectorAll('main').length` = `2`; `document.querySelector('main main')` = `true`. |
| **D11** | First screen is only a form; Sign in/mode/Analyze all solid blue; "AST only" jargon; nav is 3 items | **CONFIRMED** | `analyze.js:73-250` (form-only `#/`); `index.html:71` + `analyze.js:189,255-256` (`btn-primary`); `analyze.js:213,260` (`AST only`); `index.html:36-40` (3 nav links) | `hasHero=false`, `firstHeading="Analyze Python repository"`, `navCount=3` (`Analyze`, `History`, `Status`), `signIn`/`modeQuick`/`submit` all `rgb(96, 165, 250)`, `hasAstOnlyBadge=true`, `hasAstOnlyCopy=true`. |
