# CodeScribe AI v2 — 15 Representations Catalogue (`representations.md`)

Every visual and structural representation (`R1`–`R15`) is mapped to its backing API data, Reading Level behavior, motion tier, and owning route(s).

| ID | Representation | Backing Data | Reading Level Adaptation | Motion Tier | Route(s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R1** | **Code Map (Topological Transit Atlas)** | `graph` (`nodes, edges, levels`) joined with `tree` | Beginner hides dense stubs; Builder/Expert show full tracks & lenses | Tier 0 (1:1 pan/zoom, instant lens morph) | `#/p/:job/map` |
| **R2** | **Fare Zones (`level` Layers)** | `graph.levels` (callers `>0` left/above, leaves `0` right/below) | Beginner labels zones plainly; Expert shows raw `level` integer | Tier 0 (static zone bands) | `#/p/:job/map`, `#/p/:job` |
| **R3** | **City Blocks / Module Lanes & MiniMap** | `graph` grouped by `module` + `computeLayout` | Compact thumbnail on Overview/Library; full legend on Map | Tier 0 | `#/`, `#/p/:job`, `#/library` |
| **R4** | **Guided Possible-Path Journey** | `buildGuidedTour(model)` (5 stops) + edges | Beginner narrates each hop; Builder/Expert expose fork branches | Tier 3 (play/pause train; static+stepper if reduced) | `#/p/:job/journey`, `#/` |
| **R5** | **Function Anatomy Diagram** | `symbol` (`params, returns, raises, sideEffects`) | Beginner emphasizes inputs/outputs; Expert highlights side-effect plugs | Tier 3 (60ms stagger, once per fn/session) | `#/p/:job/fn/:id` |
| **R6** | **1–2 Hop Neighbourhood Graph** | `model.getNeighbourhood(id, 2)` | Shows direct callers (`used by N`) and callees | Tier 0 | `#/p/:job/fn/:id` |
| **R7** | **Cycle Loops & SCC Gallery** | `graph.cycles`, `insights.cycles` | Plain warning for Beginner; full SCC member list for Expert | Tier 0 (red loop stroke, no pulse) | `#/p/:job/map`, `#/p/:job/health` |
| **R8** | **Solid vs. Heuristic Edge Encoding** | `edge.confidence`, `edge.type` (`calls`, `instantiates`, `imports`) | Always labeled *"Possible path, not a recording of a run."* | Tier 0 | `#/p/:job/map`, `#/p/:job/journey` |
| **R9** | **Grounding & Fact-vs-Claim Panel** | `symbol.grounding` (`score, badge, issues, provider`) | Plain trust badge for Beginner; raw verifier issues for Expert | Tier 0 | `#/p/:job/fn/:id`, `#/p/:job/health` |
| **R10** | **7-Station Pipeline & Story** | `job.stage`, `job.progress`, `job.cacheHits`, `job.degradedCount` | Plain stage labels + batch dots (`max 24`) | Tier 2 (linear progress fill, count-delta dots) | `#/build/:job`, `#/how` |
| **R11** | **Coverage & Health Ring** | `graph.docstringCoverage`, `overview` | Single percentage ring + plain summary | Tier 0 (instant stroke-dashoffset) | `#/p/:job`, `#/p/:job/health` |
| **R12** | **Module × Module Dependency Matrix** | `graph.edges` aggregated by `module` | Collapsed/summary for Beginner; expanded matrix for Expert | Tier 0 | `#/p/:job/health` |
| **R13** | **Accessible Synced Station List** | `model.rankOrder` + `tree` | Full keyboard-navigable list synced with Map selection | Tier 0 (0ms selection) | `#/p/:job/map` |
| **R14** | **Classic Mermaid & Export Bundles** | `/diagram?type=&root=&depth=` (`1–6`), `/export?format=` | Root autocomplete + depth `1–6` + theme-aware SVG | Tier 0 (theme re-render without layout shift) | `#/p/:job/export` |
| **R15** | **Overview & Centrality Leaderboard** | `overview`, `insights`, `graph.pagerank` | Top-5 stations & stat tiles | Tier 0 | `#/p/:job`, `#/p/:job/health` |
