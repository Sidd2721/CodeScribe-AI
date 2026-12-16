# UX Skill Stack & Library Credits

**Phase 0 Environment Check**
- **Node.js**: `v26.5.1`
- **Python 3**: `Python 3.14.2` (`py -3`)
- **Pillow (PIL)**: `13.0.0` (verified via `py -3 -c "import PIL; print('PIL:', PIL.__version__)"`)
- **Local Skill Installation**: None of the 7 Phase 0 skill repositories were installed locally in `.agents/skills` or `~/.agents/skills`. Metadata, file trees, licenses, and key `SKILL.md` / `README.md` documents were fetched directly from GitHub (`api.github.com` and `raw.githubusercontent.com`) on `2026-12-16`.

---

## Phase 0 Skill Stack Inventory

| Repository | Commit SHA | Commit Date (UTC/Repo) | License | Scheduled Skills / Scripts | Actually Loaded & Read |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `emilkowalski/skills` | `2f93ed7588b9` | `2026-12-16 18:13:34` | `MIT` | `emil-design-eng`, `animate`, `choreograph`, `animation-performance`, `gestures`, `mobile-native`, `pick-ui-library`, `find-animation-opportunities`, `review-animations`, `remove-animations` (all verified in `skills/*/SKILL.md`) | `skills/find-animation-opportunities/SKILL.md` (144 lines, full), `skills/emil-design-eng/SKILL.md` (first 121 lines) |
| `ConardLi/garden-skills` | `bd5d426380cf` | `2026-12-13 17:20:37` | `MIT` | `web-design-engineer` (Design Read, style recipes, anti-cliche, oklch, reduced-motion) | `skills/web-design-engineer/SKILL.md` (first 121 lines, including Step 2b Design Read & 5 dials) |
| `elayadesign/ai-design-skills` | `456d9e0d3e2d` | `2026-11-01 23:24:09` | `MIT` | `figma-designer`, `landing-page-design` (both verified in `skills/*/SKILL.md`) | `skills/figma-designer/SKILL.md` (first 121 lines: spacing, radius, two-layer color tokens, typography, contrast) |
| `MengTo/Skills` | `30252786b117` | `2026-12-16 12:32:33` | `MIT` | `optimize-web-animations`, `no-ai-design-slop`, `audit-ai-design-slop`, `iterate-until-verified`, `workflow-score-to-target`, `audit-reference-originality` (all verified in `agent-skills/`) | `agent-skills/codex/audit-reference-originality/SKILL.md` (first 121 lines), `agent-skills/ui/no-ai-design-slop/SKILL.md` (first 121 lines) |
| `jakubkrehel/skills` | `f8457b0f6c78` | `2026-12-12 16:30:22` | `MIT` | `better-interface`, `better-ui`, `better-typography`, `better-colors`, `better-accessibility`, `better-layout`, `better-writing`, `state-machine`, `break`, `interface-review` (all verified in `skills/*/SKILL.md`) | `skills/better-interface/SKILL.md` (127 lines, full) |
| `codeswithroh/tastemaker` | `e94338dcfcbe` | `2026-12-07 11:26:20` | `MIT` | `generate_palette.py`, `check_contrast.py`, `anti_slop_scan.py`, `audit_motion.py` (all verified in `skills/tastemaker/scripts/`) | `skills/tastemaker/SKILL.md` (first 121 lines) |
| `Owl-Listener/designer-skills` | `42241ae6e1f7` | `2026-11-30 23:30:14` | `MIT` | `ux-strategy:frame-problem` (`/frame-problem` command in `ux-strategy/README.md`), `ui-design`, `interaction-design`, `design-systems`, `visual-critique`, `design-ops` (all verified in repo tree) | `ux-strategy/README.md` (22 lines, full) |

---

## Frontend Runtime Libraries (CodeScribe AI Current Baseline)

Observed in `C:\Users\avadu\CodeScribe-AI\public\index.html` (read-only inspection):
- **marked** (`18.4.0`) — Markdown rendering (`cdn.jsdelivr.net/npm/marked@18.4.0/lib/marked.umd.js`)
- **DOMPurify** (`3.5.1`) — HTML sanitization (`cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js`)
- **Mermaid** (`12.4.1`) — Diagram rendering (`cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.min.js`)
- **highlight.js** (`11.11.1`) — Syntax highlighting (`cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.11.1/...`)
