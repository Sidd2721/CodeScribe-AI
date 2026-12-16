# Required `data-testid` Selectors (28)

All 28 `data-testid` attributes required for E2E and Playwright smoke/accessibility tests (AC-80, AC-81, AC-82):

## Shell & Global Controls (`public/index.html`)

| `data-testid` | Element | Purpose |
| --- | --- | --- |
| `theme-toggle` | `<button>` | Toggles dark (Graphite) and light theme, persisted in `localStorage`. |
| `signin-button` | `<button>` | Opens Clerk sign-in modal (or mock sign-in in `?mock=1`). |
| `user-menu` | `<div>` | Signed-in user menu trigger and dropdown (Account, History, Sign out). |
| `error-banner` | `<div>` | Global `aria-live="polite"` error banner for network and API errors. |
| `retry-button` | `<button>` | Retries the failed request inside `error-banner`. |

## Analyze View (`public/js/views/analyze.js`)

| `data-testid` | Element | Purpose |
| --- | --- | --- |
| `analyze-tab-paste` | `<button>` | Switches source input to Paste Python code. |
| `analyze-tab-github` | `<button>` | Switches source input to public GitHub repository URL. |
| `analyze-tab-zip` | `<button>` | Switches source input to `.zip` archive upload. |
| `analyze-input-code` | `<textarea>` | Python source code input for Paste tab. |
| `analyze-input-url` | `<input>` | GitHub repository URL input for GitHub tab. |
| `analyze-input-file` | `<input type="file">` | `.zip` file input for Zip tab. |
| `analyze-mode-quick` | `<button>` / `<input>` | Selects Quick (offline) analysis mode. |
| `analyze-mode-standard` | `<button>` / `<input>` | Selects Standard (AI-assisted) analysis mode. |
| `analyze-submit` | `<button>` | Submits the analysis request to `POST /api/analyze`. |

## Progress View (`public/js/views/progress.js`)

| `data-testid` | Element | Purpose |
| --- | --- | --- |
| `progress-view` | `<section>` | Container for the 6-stage pipeline progress display. |
| `progress-counter` | `<span>` | Displays completed vs total symbols (e.g. `42 / 130`). |
| `progress-degraded-badge` | `<span>` | Indicates `degraded_count > 0` or `done_degraded` status. |

## Workspace, Tree, Docs, Diagrams & Export (`public/js/views/workspace.js` & `public/js/components/*.js`)

| `data-testid` | Element | Purpose |
| --- | --- | --- |
| `tree-root` | `<div>` / `<ul>` | Left-pane symbol tree root container. |
| `doc-panel` | `<section>` | Center-pane documentation panel for the selected symbol. |
| `doc-summary` | `<div>` | Symbol documentation summary text. |
| `doc-evidence` | `<div>` | Evidence strip showing signature, file/line range, decorators, and edges. |
| `grounding-badge` | `<span>` / `<button>` | Grounding score badge (`green`, `amber`, `red`) with issues popover. |
| `tab-diagrams` | `<button>` | Switches right-pane tab to Mermaid diagrams. |
| `tab-insights` | `<button>` | Switches right-pane tab to graph insights & hotspots. |
| `tab-export` | `<button>` | Switches right-pane tab to export & job deletion. |
| `diagram-canvas` | `<div>` | Container where Mermaid renders the active SVG diagram. |
| `export-md` | `<button>` / `<a>` | Downloads Markdown documentation bundle (`format=md`). |
| `export-json` | `<button>` / `<a>` | Downloads JSON documentation export (`format=json`). |
