# Decisions Log (append-only)

- 2026-12-16 [C]: Created `agent/c-main` worktree at `../codescribe-ai-c` from `agent/b-backend` (`17bfcb0`) so Agent C can work independently without colliding with Agent B's active `codescribe-ai-target` working tree.
- 2026-12-16 [C]: Moved legacy prototype files (`"frontend/ templates/index.html"`, `static/script.js`, `static/style.css`) to `public/legacy/` instead of `ref/` because `ref/` is gitignored and `public/legacy/` keeps the reference tracked cleanly.
- 2026-12-16 [C]: Used empty placeholders (`DATABASE_URL=`, `TEST_DATABASE_URL=`) in `.env.example` rather than dummy credential-bearing database URL examples, avoiding false positives in the staged-secret scan.
