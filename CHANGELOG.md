# Changelog

## [2.0.0-ux-rc1] — `ux/redesign` (Dark Launch Ready)

### Added (`public/v2/`, `docs/ux/`)
- **Strangler Rollout (`?ui=v2`, `public/ui-flags.json`)**: Dark-launch v2 SPA shell alongside the legacy frontend (`{"default":"legacy"}`) with zero backend changes (`app/`, `api/`, `migrations/` untouched).
- **Design System & Tokens**: Two-layer `oklch` tokens (`tokens.json`, `public/v2/styles/tokens.css`) synthesizing **Transit Atlas** (Light), **Night Control Room** (Dark), and **Blueprint** (Map Stage grid/zone ticks), plus self-hosted `Inter` and `JetBrains Mono` `.woff2` subsets (`public/v2/vendor/fonts/`).
- **Pure Topological Code Map Engine (`public/v2/engine/`)**: Deterministic layered layout (`level` fare zones, 6-sweep barycenter crossing reduction, Tarjan SCC cycle rings, octilinear 45/90-degree track routing, greedy label collision + LOD, Web Worker for `>200` nodes, Canvas 2D fallback for `>400` elements).
- **14 Hash Routes (`public/v2/views/`)**: Home (`#/`), New (`#/new`), Building (`#/build/:job`), Overview (`#/p/:job`), Code Map (`#/p/:job/map`), Guided Journey (`#/p/:job/journey`), Function Anatomy (`#/p/:job/fn/:id`), Health (`#/p/:job/health`), Classic Diagrams & Export (`#/p/:job/export`), How It Works (`#/how`), Saved Library (`#/library`), System Status (`#/status`), Account & Privacy (`#/account`), and 404/Error (`#/*`).
- **22 Accessible Components & Strict Security**: `public/v2/components/` with `>= 44px` touch targets, `prefers-reduced-motion` + in-app toggle, vendored `dompurify@3.5.1`, `marked@18.4.0`, `mermaid@12.4.1`, `highlight.js@11.11.1` with SHA-256 checksums (`public/v2/vendor/checksums.json`).
- **Resilience & K1 Single-Driver Polling**: `public/v2/client/` with ETag `304` cache, `AppError` for RFC 9457 `problem+json` + HTML platform errors, Web Locks + BroadcastChannel K1 driver election, and `cs2:` storage allow-list.

### Fixed (Defects D1–D11)
- **D1–D2**: Full-bleed responsive Code Map stage and working mobile/tablet drawer breakpoints.
- **D3–D5**: Classic Mermaid depth `1–6`, root-symbol `<datalist>` autocomplete, and dynamic light/dark Mermaid re-rendering.
- **D6–D8**: Pointer Events 1:1 pan/zoom with single `AbortController` cleanup, `sessionStorage` camera persistence across tabs, and exact node ID matching.
- **D9–D11**: Self-hosted `Inter`/`JetBrains Mono` fonts, single `<main id="app-main">` landmark, guided Home hero + plain-language `Instant` vs `Smart` modes.
