# AGENTS.md — blastoinc/website

Follow `CLAUDE.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`, and `docs/SETUP.md`.

- All website pages are written in the **Blasto programming language** (`*.blasto`) and compiled via `blastoinc/blasto`.
- Keep all product marketing on `blasto.dev` under path-based routes (`/`, `/pulse/`, `/vibe/`, `/bots/`, `/core/`, `/blasto/`, `/pricing/`, `/docs/`, `/blog/`, `/updates/`, `/cloudflare/`, `/contact/`).
- Preserve self-hosted MP4 media (`/blasto.mp4`) — never embed YouTube iframes.
- Keep zero `blasto333` or legacy `foreman` branding in user-facing pages.
- Run CI via `.github/workflows/ci.yml` to verify all `.blasto` tests, generated HTML routes, WASM demos, and Wrangler dry-run packaging.
