# CodeScribe AI — Phase 0 Reference Board & Design Reads

> **Research Note (Tooling & Workspace)**: Firecrawl MCP is unavailable in this session; all 6 external references were inspected via `search_web`. CodeScribe AI's current UI and problem context were grounded by read-only inspection of `C:\Users\avadu\CodeScribe-AI` (`public/index.html`, `docs/PROJECT_REPORT.md`).

---

## 1. Reference Map to CodeScribe's 15 Representations (R1–R15)

For traceability across Phase 0–3, CodeScribe AI's 15 core information representations are indexed as:
- **R1**: Repository Overview & Mode/Privacy Framing
- **R2**: Module & File Hierarchy Tree
- **R3**: Symbol Catalog (Classes, Functions, Methods)
- **R4**: Symbol Narrative (Summary, Description, Notes, Examples)
- **R5**: Signature & Contract Facts (Parameters, Returns, Raises, Side Effects)
- **R6**: Source Location & Code Snippet Evidence
- **R7**: Grounding Score, Verifier Issues & Provider Provenance
- **R8**: Call / Called-By Relationship Graph (with Confidence)
- **R9**: Architecture Diagram (Module/Boundary Topology)
- **R10**: Callflow Diagram (Execution/Invocation Paths)
- **R11**: Class Inheritance Diagram
- **R12**: Graph Insights (Centrality, Cycles, Entry Points, Dead Code, Coverage)
- **R13**: Job Pipeline Progress & Degraded-Fallback Telemetry
- **R14**: Job History & Personal-Data Privacy Ledger
- **R15**: System Health, Operational Metrics & Export Bundles

---

## 2. Reference Board (6 References)

### 1. Python Tutor (`pythontutor.com`)
- **Pattern to Learn**: Synchronized split-pane mental model—source code with line-level anchors on the left, structured architectural state (frames, objects, pointers, console) on the right, plus deterministic step/depth navigation.
- **What to Avoid**: Dated 2010s textbook chrome, cramped fixed-width boxes, and cluttering the canvas with VCR controls when the user is browsing static AST facts rather than stepping a live interpreter.
- **Representations Informed**: **R4, R5, R6, R8** (pairing AST/source evidence directly alongside narrative explanation and call/object links).
- **Originality Check**: *Low risk / Clear.* We adopt only the dual-pane source-to-structure synchronization principle, not Python Tutor's visual styling, colors, or runtime heap-box drawings.

### 2. Linear (`linear.app`)
- **Pattern to Learn**: Native-feeling dark/light surface ladders using subtle hairline borders (`1px` low-opacity dividers) instead of heavy drop shadows; restrained single chromatic accent reserved for active focus/primary actions; optical typographic hierarchy using muted text opacity for metadata; keyboard-first navigation (`/` to filter tree, `Cmd/Ctrl+K` command menu).
- **What to Avoid**: Ultra-low-contrast gray-on-charcoal metadata that fails WCAG 4.5:1 body contrast, or hiding essential actions behind undocumented single-key shortcuts.
- **Representations Informed**: **R1, R2, R3, R7, R14** (dense symbol tree, compact metadata badges, high-craft workspace shell).
- **Originality Check**: *Low risk / Clear.* We adopt structural surface-ladder discipline and keyboard ergonomics, not Linear's lavender `#5e6ad2` brand hue, copy, or issue-tracker domain metaphors.

### 3. Vercel Dashboard (`vercel.com/dashboard`)
- **Pattern to Learn**: High-contrast monospace (`Geist Mono` / `JetBrains Mono`) reserved strictly for technical identifiers (hashes, request IDs, durations, status codes); semantic color used *only* as signal (Ready/Degraded/Error); structured chronological job/build step ledgers with clear delta/status pills.
- **What to Avoid**: Oversized decorative preview thumbnails or marketing hero cards inside an operational analysis view.
- **Representations Informed**: **R13, R14, R15** (job progress pipeline, `done_degraded` telemetry, system health/24h status, error banners with request IDs).
- **Originality Check**: *Low risk / Clear.* Monospace technical ledgers and semantic status pips are standard developer-tool grammar; no Vercel branding, layout cloning, or copy is reused.

### 4. Stripe Docs (`docs.stripe.com`)
- **Pattern to Learn**: Three-column progressive disclosure—persistent navigation rail (Col 1), structured prose + parameter/returns/raises tables (Col 2), and sticky code/evidence/export panel (Col 3) with one-click copy and non-selectable prompt/line-number affordances.
- **What to Avoid**: Scroll-hijacking or heavy JS scroll-listeners that cause layout shift; forcing a 3-column layout onto narrow (`<1024px`) viewports without clean collapse.
- **Representations Informed**: **R2, R3, R4, R5, R6** (symbol tree + structured parameter/returns/raises contract + sticky AST source evidence).
- **Originality Check**: *Low risk / Clear.* Three-column technical documentation is an industry-standard pattern; CodeScribe adapts it to Python AST inspection rather than HTTP REST API sandboxes.

### 5. Observable / D3 Gallery (`observablehq.com/@d3/zoom-with-tooltip`, `force-directed-graph`)
- **Pattern to Learn**: Smooth `d3-zoom` / SVG pan-and-zoom bound to an outer viewport with `<g>` transform, `scaleExtent` bounds, keyboard/button zoom controls alongside pointer pan, and non-blocking hover/click node inspection without listener leaks on tab switches.
- **What to Avoid**: Unbounded force-directed hairballs on >200 nodes, or SVG DOM hover handlers that lag on large graphs without canvas/bounded-depth fallback.
- **Representations Informed**: **R8, R9, R10, R11, R12** (interactive Mermaid/SVG diagrams, bounded depth 1–6, root-symbol focus, centrality/cycle inspection).
- **Originality Check**: *Low risk / Clear.* Standard `d3-zoom` / SVG viewport interaction mechanics; no Observable notebook prose or visual theme is copied.

### 6. Harry Beck London Underground Map (1933 Topological Diagram)
- **Pattern to Learn**: Topology over physical geography—prioritize sequence, entry/exit interchanges, and clean octilinear/orthogonal routing over raw spatial fidelity; magnify dense central cores (high-centrality hubs) while compressing peripheral leaves; use distinct, color-blind-safe line coding with explicit legend/shape redundancy.
- **What to Avoid**: Relying on color alone to distinguish edge types (must pair with stroke style/labels), or letting overlapping labels collide in dense central clusters.
- **Representations Informed**: **R9, R10, R12** (Architecture topology, Callflow paths, central-symbol & cycle highlighting).
- **Originality Check**: *Low risk / Clear.* Topological graph abstraction is a universal information-design principle; no Transit for London iconography or roundel motifs are used.

---

## 3. P0 Design Read & Problem Framing (`ux-strategy:frame-problem` + `web-design-engineer`)

### Problem Framing
CodeScribe AI already has a strong deterministic backend (AST extraction, NetworkX graph metrics, constrained AI verification, and offline fallback), but its current no-build static frontend fragments the developer's mental model across disconnected forms and cramped containers: the entry screen leads with a bare form and undifferentiated blue buttons, the workspace squeezes diagrams into narrow columns (`D1`/`D2`), lacks a root-symbol picker (`D4`) and keyboard-accessible pan/zoom (`D6`), ignores light/dark theme parity in diagrams (`D5`), and drops state on tab switches (`D7`). The overhaul must unify CodeScribe AI into a calm, high-trust developer workbench where deterministic facts and AI explanations are visibly separated, diagrams have full-bleed interactive breathing room, and every operational state (Quick vs. Standard, `done_degraded`, RFC 9457 errors) is immediately legible.

### Constraints
1. **Backend Frozen**: Zero changes to `app/`, `api/`, `migrations/`, or OpenAPI contracts.
2. **No-Build Static Frontend**: Pure HTML/CSS/ES Modules in `public/` (no bundler/framework rewrite), preserving all existing Playwright DOM IDs/contracts.
3. **Security & Accessibility**: Strict Mermaid mode, DOMPurify sanitization, WCAG AA contrast (`>=4.5:1` body, `>=3:1` UI/large), full keyboard navigation, and `prefers-reduced-motion` support.
4. **Performance**: Respect Vercel 4.5 MB payload limit (3.0 MB warning) and bounded diagram depth (`1–6`).

### 5 Design Read Dials (`mode = OVERHAUL`)
```yaml
Design Read:
  artifact: developer-workbench-webapp
  audience: Python maintainers, code reviewers, security-conscious engineers, operators
  visual-language: precision-technical-workbench (hairline surfaces, semantic-only color, paired sans + mono)
  mode: OVERHAUL
  visual-variance: 4/10    # Structured workbench; consistent chrome across 6 screens, varied density per task
  motion-intensity: 3/10   # Restraint-first (Emil Kowalski); zero motion on 100+/day actions, fast ease-out on transitions
  information-density: 8/10 # High-density developer tool (tree + contract tables + evidence + telemetry)
  asset-dependence: 2/10   # Typography, SVG diagrams, and crisp icons carry the UI; no decorative stock/illustrations
  brand-fidelity: 7/10     # Preserve CodeScribe AI identity, Quick vs. Standard trust model, and fact-first framing
```

---

## 4. P0 Motion Opportunity Audit (`emilkowalski/skills: find-animation-opportunities`, READ-ONLY)

**Operating Posture**: Restraint-first. Every candidate is gated by **Frequency**, **Purpose**, **Speed** (`<300ms` UI budget), and **Function**. Tokens: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`. All motion MUST respect `@media (prefers-reduced-motion: reduce)` by disabling transforms/transitions or collapsing to instant state swaps.

### Surfaces Audited (S1–S10)
- **S1**: Analyze / Landing (source tabs, sample loader, mode selector)
- **S2**: Job Progress Card (`progress-card`, stage & bar)
- **S3**: Workspace Overview & Export Bar
- **S4**: Symbol Tree & Filter (`symbol-tree`, `tree-filter`)
- **S5**: Symbol Detail, Contract Tables & AST Evidence (`symbol-detail`)
- **S6**: Diagrams Canvas & Controls (`mermaid-container`, depth/type/root)
- **S7**: Insights (centrality, cycles, entry points, coverage)
- **S8**: History & Privacy (`history-rows`, Export/Erase My Data)
- **S9**: System Health & 24h Status (`status-content`)
- **S10**: Global Chrome (Topbar nav, theme toggle, error/warning banners)

### What MUST Animate (Surviving Gate)

| # | Surface | Trigger / Moment | Purpose | Frequency | Exact Values & Rules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **S10** | Error / Warning banner enter & exit (`#error-banner`, `#warning-banner`) | Preventing jarring change + spatial consistency | Occasional | Enter via `@starting-style` from `opacity: 0; transform: translateY(-8px)` → settled, `transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out)`; exit reverses. |
| 2 | **S2** | Job progress bar fill (`#progress-fill`) | State indication (continuous progress) | Occasional | `transition: width 240ms linear` (linear is required for continuous progress). Never pulse/shimmer if `prefers-reduced-motion: reduce`. |
| 3 | **S1 / S3 / S6 / S8** | Primary & secondary button press (`:active`) | Feedback (confirming press) | Tens/day | `transform: scale(0.97)` on `:active`, `transition: transform 140ms var(--ease-out)`. Subtle enough for frequent clicks. |
| 4 | **S8** | Destructive `Erase My Data` confirmation / modal | Preventing jarring change + safety friction | Rare | Modal/dialog enter: `opacity: 0; transform: scale(0.96)` → `1`, `220ms var(--ease-out)` (never `scale(0)`). Optional hold-to-confirm fill (`clip-path: inset(0 100% 0 0)`). |
| 5 | **S1** | Source tab content swap (Paste / GitHub / ZIP) | Preventing jarring change | Occasional | Subtle `opacity: 0` → `1` (`150ms var(--ease-out)`), no horizontal slide that shifts form height. |

### What MUST NOT Animate (Rejected by Gate)

| Surface | Element / Interaction | Rejection Reason (Gate Rule) |
| :--- | :--- | :--- |
| **S10** | Topbar screen switching (`.nav-tab`) & keyboard shortcuts | **100+ times/day**: Instant switch required; animation makes frequent navigation feel sluggish. |
| **S4** | Symbol tree expand/collapse, filter typing, & item selection | **100+ times/day**: High-frequency triage; tree filtering and symbol selection must be 0ms instant. |
| **S5** | Symbol detail code blocks, parameter tables, & grounding badges | **Function**: Data the user is actively reading must not move or stagger in. |
| **S6** | Diagram SVG nodes/edges on render, pan, or zoom | **Function + Performance**: Pan/zoom must track pointer/wheel 1:1 with zero artificial easing lag; nodes must not bounce/stagger on large graphs. |
| **S7 / S9** | Insights metric cards & Status 24h telemetry tables | **Function**: Operational numbers and tables must appear immediately without decorative count-up or card stagger. |
| **S10** | Theme toggle (`light` ↔ `dark`) | **Function**: Instant CSS custom-property swap avoids multi-element transition jank (`transition: all` is forbidden). |
