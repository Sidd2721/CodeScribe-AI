# Decisions Log

Append-only log for both agents. Format: `YYYY-MM-DD | Agent | Decision | Reason`.

- 2026-12-16 | Agent C | Moved legacy `frontend/ templates/index.html`, `static/script.js`, and `static/style.css` into `public/legacy/` instead of `public/` root | Preserves legacy prototype as reference without colliding with the new `public/index.html` and static assets.
- 2026-12-16 | Agent C | Added `!.env.example` and `*.log` to `.gitignore` while preserving Agent B's entries | Ensures `.env.*` ignore rule never accidentally hides `.env.example` and all log files stay untracked.
