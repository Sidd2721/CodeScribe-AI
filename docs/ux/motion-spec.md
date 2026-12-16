# CodeScribe AI v2 — Motion Specification (`motion-spec.md`)

Guided by `emilkowalski/skills` (`find-animation-opportunities`, `emil-design-eng`, `remove-animations`) and `MengTo/Skills` (`no-ai-design-slop`).

## 1. Motion Tiers & Tokens (`public/v2/styles/tokens.css`, `public/v2/fx/`)

- **Easing Curves**: `--cs-ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (entrances/feedback); `--cs-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` (drawers). `ease-in` is forbidden for UI entrances.
- **Tier 1 (100–160ms)**: `:active` button press (`scale(0.97)`, `140ms var(--cs-ease-out)`).
- **Tier 2 (160–240ms)**: View transitions (`220ms` fade + `8px` shift via `document.startViewTransition` with plain fallback), toast/banner enter (`@starting-style`, `200ms`), linear progress bar (`240ms linear`), destructive erase dialog (`220ms`, `scale(0.96)` -> `1`).
- **Tier 3 (Explanatory, disabled in reduced motion)**: Home Example train loop (paused offscreen via `IntersectionObserver` + `visibilitychange`), Journey train, Function anatomy `60ms` stagger (plays **once** per function per session).

---

## 2. S1–S10 Choreography & Leader/Follower Rules

| Surface | Leader | Follower | Motion Rule |
| :--- | :--- | :--- | :--- |
| **S1** Home | Example Map train | Stop counter (`Stop k/5`) | `1600ms` step interval; pauses when offscreen/hidden; static + Prev/Next buttons when reduced-motion. |
| **S2** Building | `job.progress` / `stage` | 7 `PipelineStation`s + batch dots (max 24) | `240ms linear` progress fill; instant step state change. |
| **S3** Overview | Route mount | Stat tiles & storyboard | Instant (`0ms`) data display; no card stagger. |
| **S4** Tree / Legend | Filter input / toggle | Visible stations/items | `0ms` instant filter (100+/day action). |
| **S5** Map Lenses | Lens `SegmentedControl` | Node color/size/opacity | Stations **never move** across lenses; instant/subtle opacity shift only. |
| **S6** Map Pan/Zoom | Pointer/wheel/keys | `<g>` transform + MiniMap viewport | `1:1` direct tracking (`0ms` lag); optional inertia decays smoothly and stops on pointerdown. |
| **S7** Journey | Play/Pause or Scrubber | Train marker + narrative + `aria-live` | Train advances along possible path; instant jump on scrubber drag. |
| **S8** Function | Route mount (1st visit) | Anatomy SVG (params -> box -> return) | `60ms` stagger once per function per session; `0ms` on repeat visits. |
| **S9** Status / Health | API response | Traffic lights & coverage ring | `0ms` instant render; no decorative count-up. |
| **S10** Shell / Chrome | Route / Theme / Dialog | `<main data-page>` / `data-theme` / Dialog | `220ms` view transition; `0ms` theme swap (never `transition: all`). |

---

## 3. Reduced-Motion & `remove-animations` Audit

- **Dual Gate**: `isReducedMotion()` in `public/v2/fx/motion.js` honors both `@media (prefers-reduced-motion: reduce)` and the persistent in-app `Motion: Off` toggle (`data-reduce-motion="true"`). When active, all CSS duration tokens collapse to `0ms`, `transitionView()` skips `startViewTransition`, and Home/Journey loops remain static with manual Prev/Next controls.
- **`remove-animations` Audit**: Verified zero `transition: all`, zero `scale(0)` entrances, zero `ease-in` UI entrances, zero animations on `.nav-tab` / `#symbol-tree` / pan-zoom / metrics tables, and zero decorative pulsing on status pips.
