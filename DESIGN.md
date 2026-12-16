# CodeScribe AI — Design System & Architecture (`v2`)

**Direction**: **Transit Atlas (Light) + Night Control Room (Dark) + Blueprint Map Stage Accents**  
**Mode**: `OVERHAUL` | **Checkpoint 1 Decision**: Synthesized from Phase 1 Style Frames A, B, and C.

---

## 1. Visual Thesis & Rationale

| Rule | Specification | Reason |
| :--- | :--- | :--- |
| **Dual-Mode Synthesis** | `[data-theme="light"]` uses **Transit Atlas** (warm paper `oklch(0.982 0.006 85)` + Swiss ink `oklch(0.185 0.015 255)`); `[data-theme="dark"]` uses **Night Control Room** (deep slate `oklch(0.155 0.010 260)` + crisp off-white `oklch(0.955 0.005 260)`). | Paper-like light mode maximizes long-form code/doc legibility; non-pure-black slate dark mode prevents halation fatigue during extended debugging. |
| **Blueprint Map Stage** | The Code Map stage overlays a subtle `1px` drafting grid (`24px` minor / `96px` major) and fare-zone (`level`) coordinate ticks. | Anchors the topological transit metaphor in technical drafting precision without sacrificing contrast on nodes or edges. |
| **Two-Layer `oklch` Tokens** | All colors are defined as primitives (`--p-*`) and mapped to semantic roles (`--cs-*`) in `tokens.json` and `public/v2/styles/tokens.css`. | Guarantees perceptual uniformity across hues and makes light/dark switching a single attribute swap (`data-theme`). |
| **Constant-L/C Transit Lines** | `--cs-line-1`..`--cs-line-8` share constant lightness and chroma (`L=0.53, C=0.145` light; `L=0.74, C=0.145` dark), spaced by hue. | Prevents one module line from visually overpowering another on dense dependency maps. |
| **Color-Blind-Safe Redundancy** | Every transit line and grounding state pairs color with a distinct pattern/shape (`solid`, `dashed`, `dotted`, `diamond`, `circle`, `square`, `double-track`, `cycle-loop`; `ok`/`warn`/`danger` icons). | Ensures WCAG 1.4.1 compliance: state and module identity never rely on color alone. |
| **Typography & Script Stack** | UI: `Inter`, System Sans, `"Noto Sans Devanagari"`; Code/IDs: `JetBrains Mono`, system monospace. Self-hosted WOFF2 in `public/v2/fonts/`. | Fixes D9 (`document.fonts.size === 0`), supports Devanagari fallback, and respects CSP `default-src 'self'` with zero external font CDNs. |
| **4-pt Spacing & Soft Elevation** | 4-pt scale (`4px` to `64px`), crisp `1px` hairline borders (`--cs-border`), and soft shadow elevation only on floating layers (drawers, tooltips, dialogs). | Keeps dense workspace panels sharp and scannable while reserving depth for true overlays. |
| **Restrained Motion** | Zero animation on 100+/day actions (nav tabs, tree filter/select, pan/zoom, metrics). Five gated transitions use `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`) and collapse under `prefers-reduced-motion: reduce`. | Preserves 1:1 pointer responsiveness and prevents sluggishness during daily triage. |
| **Anti-Slop Guardrails** | Zero indigo-to-purple gradients, zero gradient text, zero emojis/sparkle AI icons, zero `transition: all`, and `>= 44px` touch targets for interactive controls. | Eliminates generic AI-template visual noise and enforces WCAG touch-target ergonomics. |

---

## 2. Truth & Copy Rules

- **Fact-First Honesty**: Never claim runtime execution. Heuristic/static-inferred call edges are labeled *"Possible path, not a recording of a run."*
- **Plain-Language Modes**: Replace `"AST only"` jargon (D11) with **Instant** (offline, private, deterministic structure) and **Smart** (AI-assisted explanations verified against source facts, with deterministic fallback on `done_degraded`).
- **Error Transparency**: Every `application/problem+json` error surfaces its `code`, plain-English recovery action, `file:line` (when present), and `request_id`.

---

## 3. Learned Taste Rules (`learn-taste`, Phases 1–7)

| Learned Rule | Concrete Practice | Reason |
| :--- | :--- | :--- |
| **Join `/tree` + `/graph` on Client** | `adapters/index.js` joins `graph.nodes[]` (`id, level, rank`) with `tree` metadata (`kind, name, module`). | Live `/graph` omits `kind` and `name`; joining avoids empty station labels without modifying the frozen backend. |
| **Keep Small Snippets on Main Stage** | `layered.js` keeps `<= 4` isolated functions on the main stage instead of relegating them to the siding strip. | Single-file pasted snippets look broken if every function is pushed to a tiny bottom siding strip. |
| **Offset Labels Above/Right of Nodes** | `map.js` offsets station labels above/right of nodes rather than centered below. | Prevents station text from colliding with vertical octilinear tracks. |
| **Label Client Heuristics Explicitly** | `health.js` labels risk hotspots as a client-side heuristic and `journey.js` pins *"Possible path, not a recording of a run."* | Prevents users from mistaking static-analysis heuristics for runtime execution traces. |
| **Not Configured != Error** | `status.js` renders unconfigured AI providers (`Cerebras`, `OpenRouter`) as neutral `"Not configured"` chips, never red errors. | Optional providers being unset in local/Instant deployments is normal configuration, not a service outage. |
| **Wrap Nav at 390px** | `.cs-nav` uses `flex-wrap: wrap` and interactive controls stay `>= 44px` tall. | Eliminates horizontal overflow on `390x844` mobile viewports while preserving touch ergonomics. |
