# Third-Party Dependencies and Inspirations

Every external dependency, CDN library, and architectural inspiration used by CodeScribe AI is recorded here with its license and purpose.

## Python Runtime Dependencies
| Package | Pinned Version | License | Purpose |
|---|---|---|---|
| Flask | 3.1.0 | BSD-3-Clause | Web framework and API routing |
| httpx | 0.28.1 | BSD-3-Clause | Outbound HTTP client for LLM providers and GitHub zipball fetch |
| networkx | 3.4.2 | BSD-3-Clause | Dependency graph, SCC condensation, PageRank |
| psycopg[binary,pool] | 3.2.3 | LGPL-3.0-or-later | Neon Postgres driver and connection pool |
| clerk-backend-api | 1.1.0 | MIT | Clerk session token verification |

## Frontend CDN Libraries (Pinned)
| Library | Pinned Version | CDN Source | License | Purpose |
|---|---|---|---|---|
| marked | 15.0.7 | `cdn.jsdelivr.net/npm/marked@15.0.7/marked.min.js` | MIT | Markdown rendering |
| dompurify | 3.2.4 | `cdn.jsdelivr.net/npm/dompurify@3.2.4/dist/purify.min.js` | Apache-2.0 / MPL-2.0 | HTML & SVG XSS sanitization |
| mermaid | 11.4.1 | `cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js` | MIT | Architecture, callflow, and class diagrams (`securityLevel: strict`) |
| highlight.js | 11.11.1 | `cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.11.1/` | BSD-3-Clause | Python syntax highlighting |
| @clerk/clerk-js | 5.x (FAPI/jsdelivr) | `https://<fapi-domain>/npm/@clerk/clerk-js@5/dist/clerk.browser.js` | MIT | Browser authentication & session tokens |

## Architectural Inspirations (Ideas Only; No Copied Code)
- **DocAgent (Meta)**: Dependency-ordered documentation, SCC condensation, one-hop context, deterministic verifier.
- **RepoAgent (OpenBMB)**: Structured documentation fields and incremental updates.
- **Aider**: PageRank-based repository map and token-budget pruning.
- **CodeWiki**: Hierarchical bottom-up module and overview assembly.
- **readme-ai**: Offline degradation tier and multi-provider routing.
- **DeepWiki-Open**: Mermaid architecture/callflow diagram generation and wiki layout.
