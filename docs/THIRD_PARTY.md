# Third-Party Notices and References

Any external code, library, or idea ported into CodeScribe AI requires a license check and an entry here (maintained by Agent C; Agent B appends requests to `docs/HANDOFF_B_TO_C.md`).

## Python Dependencies
| Package | Version | License | Purpose |
| --- | --- | --- | --- |
| Flask | 3.1.0 | BSD-3-Clause | Web framework and WSGI app |
| httpx | 0.28.1 | BSD-3-Clause | HTTP client for LLM providers and GitHub fetch |
| networkx | 3.4.2 | BSD-3-Clause | Dependency graph, SCC condensation, PageRank |
| psycopg | 3.2.3 | LGPL-3.0 | Postgres driver and connection pool |
| clerk-backend-api | 1.1.0 | MIT | Clerk session token verification |

## Frontend CDN Libraries
_To be populated as CDN libraries (Markdown, HTML sanitizer, Mermaid, code highlighting, Clerk JS) are pinned._

## Design & Idea References (Read-Only)
- DocAgent (Meta): dependency-ordered documentation, SCC condensation, one-hop context, verifier.
- RepoAgent (OpenBMB): structured doc fields, incremental updates.
- Aider repo map: PageRank + token budget.
- CodeWiki: hierarchical bottom-up assembly.
- readme-ai: offline mode, multi-provider.
- DeepWiki-Open: Mermaid generation, wiki layout.
