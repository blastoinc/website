# AGENTS.md · blastoinc/website

Follow `CLAUDE.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`, and `docs/SETUP.md`.

- All website pages are written in the **Blasto programming language** (`*.blasto`) and compiled via `blastoinc/blasto`.
- Keep all product marketing on `blasto.dev` under path-based routes (`/`, `/pulse/`, `/vibe/`, `/bots/`, `/core/`, `/blasto/`, `/pricing/`, `/blog/`, `/updates/`, `/cloudflare/`, `/contact/`).
- Blasto Core, Blasto Vibe, Blasto Pulse and Blasto Bots each ship version-specific Help & Docs. Keep documentation out of the public build and navigation.
- Preserve self-hosted MP4 media (`/blasto.mp4`) · never embed YouTube iframes.
- Keep zero `blasto333` or legacy `foreman` branding in user-facing pages.
- Run CI via `.github/workflows/ci.yml` to verify all `.blasto` tests, generated HTML routes, WASM demos, and Wrangler dry-run packaging.

## Internationalization
- Every PR must localize all new user-facing copy in both en and es under i18n/locales. Keep Blasto fallback text aligned with en.json and maintain 100% key and placeholder parity.
- Use i18n/datetime.mjs for all displayed dates and times. Never hardcode English formats or show raw ISO values. Preserve machine timestamps and additive-only APIs.
- Follow spec/i18n.json and run `node test-i18n.mjs` before review.

## Deployment and licensing

Keep deployment.blasto and both catalogs aligned with spec/deployment.json
for Cloudflare Workers, Cloudflare-independent self-hosted Docker or Node.js
on a VPS, AWS or Kubernetes, and one-click local install. Preserve strict
Ed25519 license enforcement in all product runtimes. Never present
`--no-worker` as a licensing exception. Keep Worker source map uploads
disabled and signing keys outside the repository. Follow LICENSE.
