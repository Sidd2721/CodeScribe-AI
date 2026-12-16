# CodeScribe AI v2 — UX Overhaul Completion Matrix

> Audited against `C:\Users\avadu\CodeScribe-AI` (`ux/redesign`). Validated by `node scripts/check-completion.mjs`.

| ID | Requirement | Evidence | Status | Owner Phase |
| --- | --- | --- | --- | --- |
| SEC-03 | Discovery, backend contract freeze, OpenAPI SHA-256 (`40229141...`), K1 & level proof | `docs/ux/backend-baseline.md`, `docs/ux/00-discovery.md`, `tests/golden/` | PASS | P0 |
| SEC-04 | Complete `public/` wiring inventory & D1–D11 reproduction (all 11 confirmed) | `docs/ux/wiring-inventory.md` | PASS | P0 |
| SEC-05 | 6 reference sites analyzed + originality check (`reference-board.md`) | `docs/ux/reference-board.md`, `docs/ux/credits.md` | PASS | P0 |
| SEC-06 | 3 style frames (Transit Atlas A, Night Control B, Blueprint C) + P1 screenshots & AA contrast | `docs/ux/style-frames/`, `screenshots/p1/` | PASS | P1 |
| SEC-07 | Design lock synthesis (`DESIGN.md`, `.tastemaker/style-lock.md`, `tokens.json`, `tokens.css`) | `DESIGN.md`, `.tastemaker/style-lock.md`, `tokens.json`, `public/v2/styles/tokens.css` | PASS | P2 |
| SEC-08 | Vendored libs (`marked`, `dompurify`, `mermaid`, `highlight.js`) + self-hosted `Inter`/`JetBrains Mono` `.woff2` + SHA-256 checksums | `public/v2/vendor/checksums.json`, `public/v2/vendor/LICENSES/`, `public/v2/styles/fonts.css` | PASS | P2 |
| SEC-09 | Strict security wrapper (`escapeHtml`, DOMPurify, Mermaid `securityLevel: 'strict'`, no `setAttribute('style')`) | `public/v2/safe/index.js`, `docs/ux/evidence/L4/anti_slop_motion.txt` | PASS | P2 |
| SEC-11 | 22 vanilla ES module components + `state-matrix.html` verified (`>= 44px` touch targets, `prefers-reduced-motion`) | `public/v2/components/`, `public/v2/styles/components.css`, `public/v2/state-matrix.html` | PASS | P2 |
| SEC-12 | Strangler rollout (`public/ui-flags.json`, `?ui=v2`, single `<main id="app-main">`, 5/5 legacy Playwright E2E) | `public/ui-flags.json`, `public/v2/index.html`, `public/js/app.js`, `docs/ux/evidence/L2/` | PASS | P3 |
| SEC-14 | Pure map engine (`graph-model.js`, `layered.js`, `routing.js`, `labels.js`, `spatial-index.js`, `tour.js`, `layout.worker.js`) | `public/v2/engine/`, `tests/v2/unit/engine.test.mjs` (7/7 pass) | PASS | P3 |
| SEC-15 | HTTP client (ETag/304, `AbortController`, GET dedupe, `Idempotency-Key`, `AppError` `problem+json` + HTML fallback) | `public/v2/client/http.js`, `public/v2/client/errors.js`, `tests/v2/unit/adapters.test.mjs` (6/6 pass) | PASS | P3 |
| SEC-16 | K1 single-driver polling (Web Locks + BroadcastChannel + Worker timer + 429/503 backoff) | `public/v2/client/locks.js`, `public/v2/client/polling.js` | PASS | P3 |
| SEC-17 | Store & `cs2:` persistence allow-list (`store.js`, `selectors.js`, `actions.js`, `persistence.js`) | `public/v2/store/` | PASS | P3 |
| SEC-18 | Information architecture: 14 routes, 4-item top nav, `#/p/:job*` line strip, Level/Theme/Motion toggles, `Ctrl/Cmd+K`, `?` | `public/v2/router.js`, `public/v2/views/shell.js`, `docs/ux/ia.md` | PASS | P4 |
| SEC-19 | R1–R15 representations implemented across Home, Map, Journey, Function, Overview, Health, Export, How | `public/v2/views/*.js`, `docs/ux/representations.md`, `docs/ux/evidence/L3/` | PASS | P4–P6 |
| SEC-20 | Guided 5-stop tour (`buildGuidedTour`) & Architecture storyboard (`buildArchitectureStoryboard`) | `public/v2/engine/tour.js`, `public/v2/views/overview.js`, `public/v2/views/journey.js` | PASS | P4 |
| SEC-21 | Section 21 Copy Bank & Truth Rule (`Instant` vs `Smart`, `"Possible path, not a recording of a run."`, 9 Glossary terms) | `public/v2/copy/strings.js`, `public/v2/views/home.js` | PASS | P2–P5 |
| SEC-22 | Motion choreography S1–S10, `prefers-reduced-motion` + in-app toggle, `IntersectionObserver` pauser | `public/v2/fx/motion.js`, `public/v2/fx/transitions.js`, `docs/ux/motion-spec.md` | PASS | P4 |
| SEC-23 | Defects D1–D11 fixed (full-bleed map, `769-1120px` layout, depth `1-6`, root picker, theme-aware Mermaid, Pointer Events + single `AbortController`, camera persistence, exact IDs, self-hosted fonts, single `<main>`, hero + hierarchy) | `public/v2/views/map.js`, `public/v2/views/export.js`, `public/v2/styles/views-core.css`, `public/v2/styles/fonts.css` | PASS | P4–P5 |
| SEC-24 | Accessibility: axe-core 0 serious/critical, keyboard map navigation, List view (R13), WCAG AA contrast (`>= 4.5:1`) | `docs/ux/evidence/L4/a11y_audit.txt`, `docs/ux/evidence/L4/contrast.txt` | PASS | P7 |
| SEC-25 | Performance: first-route JS gzip `75.81 KB <= 150 KB`, CSS gzip `8.84 KB <= 40 KB`, 500-node layout `65.68 ms <= 150 ms` | `docs/ux/evidence/L5/perf_metrics.txt` | PASS | P7 |
| SEC-26 | Views 1–4 (`home.js`, `new.js`, `building.js`, `overview.js`) verified | `public/v2/views/home.js`, `new.js`, `building.js`, `overview.js`, `screenshots/p4/` | PASS | P4 |
| SEC-27 | Core Views 5–7 (`map.js`, `journey.js`, `function.js`) verified across F1–F7 | `public/v2/views/map.js`, `journey.js`, `function.js`, `screenshots/p7/` | PASS | P4–P7 |
| SEC-28 | Views 8–9 (`health.js`, `export.js`) with R7/R11/R12/R14 & lazy Mermaid | `public/v2/views/health.js`, `public/v2/views/export.js`, `screenshots/p7/` | PASS | P5 |
| SEC-29 | Views 10–14 (`how.js`, `library.js`, `status.js`, `account.js`, `notfound.js`) wired in `shell.js` | `public/v2/views/`, `public/v2/styles/views-rest.css` | PASS | P6 |
| SEC-30 | Break-UI F1–F7 fixtures (`0`, `1`, `60`, `600`, pathological, `done_degraded`) render with 0 errors & 0 overflow | `tests/v2/fixtures/f1-single-node.json` .. `f7-empty.json`, `screenshots/p7/` | PASS | P7 |
| SEC-31 | Import boundary enforcement (`views -> store, components, copy, safe, fx, engine`; `engine -> engine`) | `scripts/check-imports.mjs` (67 files, 134 edges, 0 violations) | PASS | P3–P6 |
| SEC-32 | Verification Ladder L0–L6 (3 consecutive L3 E2E runs, 5 spot-mutations, backend untouched) | `docs/ux/evidence/L0/` .. `L6/`, `tests/v2/e2e/verify_v2.py` | PASS | P7 |
| SEC-33 | Visual Review L7/L8 light & dark across `390x844` and `1440x900` | `screenshots/p7/` | PASS | P7 |
| SEC-34 | Release documentation (`DESIGN.md` learn-taste, `CHANGELOG.md`, `README.md`, `UX_LEDGER.md`, `release-report.md`) | `DESIGN.md`, `CHANGELOG.md`, `README.md`, `docs/ux/UX_LEDGER.md`, `docs/ux/release-report.md` | PASS | P8 |
