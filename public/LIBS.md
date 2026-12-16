# Frontend CDN Libraries

All frontend libraries are loaded from pinned npm versions on `cdn.jsdelivr.net` that are at least 14 days old (verified against the npm registry on 2026-12-16). No build step is used.

| Library | Pinned Version | Release Date | CDN URL | Purpose |
| --- | --- | --- | --- | --- |
| `marked` | `18.4.0` | 2026-11-30 | `https://cdn.jsdelivr.net/npm/marked@18.4.0/lib/marked.umd.js` | Renders structured documentation Markdown fields into HTML before sanitization. |
| `dompurify` | `3.5.1` | 2026-12-02 | `https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js` | Sanitizes all HTML produced from AI or repository documentation to prevent XSS (AC-43). |
| `mermaid` | `12.4.1` | 2026-12-01 | `https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.min.js` | Renders server-generated architecture, call-flow, and class diagrams in strict security mode. |
| `highlight.js` | `11.11.1` | 2025-01-13 | `https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.11.1/highlight.min.js` | Syntax-highlights Python code snippets and usage examples using local Graphite & Ink token styles in `public/css/app.css`. |

## Authentication SDK

- **Clerk JS (`@clerk/clerk-js`)**: Loaded dynamically in `public/js/auth.js` from the instance's Frontend API domain (`https://<frontend-api-domain>/npm/@clerk/clerk-js@5/dist/clerk.browser.js`) derived from the `clerk_publishable_key` returned by `GET /api/config`. Never loaded in `?mock=1` mode.

## Icons

- Inline 1.5px-stroke SVGs are used directly in HTML and views instead of an external icon font or bundle, keeping CSP minimal and avoiding extra network requests.
