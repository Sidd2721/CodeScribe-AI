# CodeScribe AI v2 — Information Architecture (`ia.md`)

## 1. Complete 14-Route Map (`public/v2/router.js`)

| # | Hash Route | `data-page` | Purpose |
| :--- | :--- | :--- | :--- |
| 1 | `#/` | `home` | Entry hero, autoplaying Example Code Map, 3-step strip, "What you get" cards, trust strip |
| 2 | `#/new` | `new` | 4-step guided analysis form (Source: Paste/GitHub/ZIP, Style: Instant/Smart, Options, Start) |
| 3 | `#/build/:job` | `building` | 7-station pipeline progress, batch-dot telemetry, K1 open-tab notice, "Peek at the map" |
| 4 | `#/p/:job` | `overview` | Repository summary, stat tiles, health ring, 5-stop tour card, top-5 stations, storyboard |
| 5 | `#/p/:job/map` | `map` | Full-bleed interactive Code Map stage with 5 lenses, legend, search, inspector, and list view |
| 6 | `#/p/:job/journey` | `journey` | Guided possible-path walkthrough with play/pause train, scrubber, and fork selector |
| 7 | `#/p/:job/fn/:id` | `function` | Function anatomy SVG, contract (params/returns/raises/side effects), grounding, 1–2 hop graph |
| 8 | `#/p/:job/health` | `health` | Coverage ring, grounding mix bar, cycles, dead-code candidates, hotspots, module matrix |
| 9 | `#/p/:job/export` | `export` | Classic Mermaid diagrams (`Architecture`, `Call-flow`, `Class`) + JSON/MD/HTML/API exports |
| 10 | `#/how` | `how` | 7-chapter pipeline story, security model, fact-vs-claim trust, FAQ, and 9-term glossary |
| 11 | `#/library` | `library` | Saved job card grid with mini maps, `done_degraded`/K1 status, resume, and cursor pagination |
| 12 | `#/status` | `status` | Service traffic lights (DB, Auth, Providers: `Up | Not configured | Down`) + `<details>` metrics |
| 13 | `#/account` | `account` | Identity, quota, "Export my data", type-to-confirm "Erase my data" (`cs2:*` wipe), sign out |
| 14 | `#/*` | `notfound` | Friendly 404 + `problem+json` error structure & next-step guidance |

### Allowed Query Parameters
Only three non-sensitive query keys are parsed/synced by `router.js`: `lens` (`structure | zones | importance | trust | cycles`), `sel` (selected symbol ID), and `lvl` (`beginner | builder | expert`).

---

## 2. Navigation Structure

- **Primary Topbar (`public/v2/views/shell.js`)**: Maximum 4 primary links (`Analyze` -> `#/new`, `Library` -> `#/library`, `How it works` -> `#/how`, `Status` -> `#/status`) plus the Account/Sign-in chip (`#/account`).
- **Secondary Project Line Strip**: Appears on `#/p/:job*` routes with 5 tabs (`Overview`, `Map`, `Journey`, `Health`, `Export`) and a monospace `job:<id>` badge.
- **Persistent Global Controls**:
  - **Reading Level** (`Beginner | Builder | Expert`): Stored in `cs2:level` and synced to `?lvl=`; adjusts technical depth (e.g., expanding the modules × modules matrix in `health.js` for `Expert`).
  - **Theme** (`System | Light | Dark`): Stored in `cs2:theme`; switches `html[data-theme]` between Transit Atlas (Light) and Night Control Room (Dark).
  - **Reduce Motion** (`Motion: On | Off`): Stored in `cs2:reduce_motion`; overrides animations alongside OS `prefers-reduced-motion`.
  - **Mode Provenance Chip**: Visible when an active job is loaded (`Instant · <status>` or `Smart · <status>`).

---

## 3. Command Palette, Shortcuts & Glossary

- **Command Palette (`Ctrl/Cmd + K`)**: Modal quick-jump to routes, Glossary drawer, and Reduce Motion toggle.
- **Keyboard Shortcuts (`?`)**: Help dialog listing `Ctrl/Cmd + K`, `?`, `/` (Map search), `Arrow` keys (connected station traversal), `Enter` (open Function page), and `Esc` (close drawer/dialog).
- **Glossary Drawer**: Accessible from the topbar on any route; presents all 9 Section 21 plain-English definitions (`AST`, `Symbol`, `Caller / Callee`, `Level (Fare Zone)`, `Centrality (Rank)`, `Cycle`, `Entry Point`, `Grounding`, `Heuristic Edge`).
