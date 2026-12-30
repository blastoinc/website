# AGENTS.md · blastoinc/website

Follow `CLAUDE.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`, and `docs/SETUP.md`.

- All website pages are written in the **Blasto programming language** (`*.blasto`) and compiled via `blastoinc/blasto`.
- Keep all product marketing on `blasto.dev` under path-based routes (`/`, `/pulse/`, `/vibe/`, `/bots/`, `/core/`, `/node/`, `/app-forge/`, `/os/`, `/blasto/`, `/pricing/`, `/download/`, `/blog/`, `/updates/`, `/videos/`, `/cloudflare/`, `/contact/`).
- Blasto Core, Blasto Vibe, Blasto Pulse and Blasto Bots each ship version-specific Help & Docs. Keep documentation out of the public build and navigation.
- Preserve self-hosted MP4 media (`/blasto.mp4`) · never embed YouTube iframes.
- Keep zero `blasto333` or legacy `foreman` branding in user-facing pages.
- Run CI via `.github/workflows/ci.yml` to verify all `.blasto` tests, generated HTML routes, WASM demos, and Wrangler dry-run packaging.

## Internationalization
- Every PR must localize all new user-facing copy in both en and es under i18n/locales. Keep Blasto fallback text aligned with en.json and maintain 100% key and placeholder parity.
- Use i18n/datetime.mjs for all displayed dates and times. Never hardcode English formats or show raw ISO values. Preserve machine timestamps and additive-only APIs.
- Follow spec/i18n.blastospec and run `node test-i18n.mjs` before review.

## Customer installation

Every Blasto product is free. People install it with the installer app in `blastoinc/stack-installer`, with Docker or in their own Cloudflare account. `/download/` shows the three ways, for people who are not developers first, and follows [spec/downloads.blastospec](spec/downloads.blastospec). Every download comes from GitHub Releases and every image from `ghcr.io/blastoinc`. Link the self-hosting guide in each repository instead of repeating its commands or settings. Never ask customers to paste keys, and never host the installer interface on this website. Keep [docs/INSTALL.md](docs/INSTALL.md) in step with the installer. Product pages show only the short note in deployment.blasto.

## Deployment copy

Public pages describe what Blasto does for customers, never how the platform
is built or hosted. Docker and Cloudflare are named only where people choose how
to install. Keep deployment.blasto and both catalogs aligned with
spec/deployment.blastospec, which lists the terms to leave out. The open-source
Blasto language may be discussed and linked anywhere. Say that the products are
free. /pricing/ names their MIT license. Keep Worker source map uploads disabled.
Follow the compiled-only distribution invariant in spec/deployment.blastospec
for every deploy. See [spec/README.md](spec/README.md) for the other rule files.

## Free, without accounts or tracking

Every product is free for teams of every size. There is no signup, trial, checkout, invite or waitlist, and the website needs no other service. `/pricing/` says so, and says once that an AI provider, Cloudflare or a database company may charge the customer directly.

The former APIs answer 410 and the former signup pages lead to `/download/`. Follow [spec/closed-api.blastospec](spec/closed-api.blastospec). Never bring back a form that asks visitors for personal data.

Add no analytics, tracking cookies or third-party scripts. The Worker logs, stores and forwards nothing. The only stored values are the visitor's own language and theme choices. `/pricing/#privacy` promises this, so change that text first if it ever stops being true. People follow new versions with `/updates/feed.xml` or GitHub Releases, and send problems and requests to https://github.com/blastoinc/bugs.

## Language Requirement (Blasto Only)
All Cloudflare Worker application logic in this repository must stay written in the **Blasto programming language** (`.blasto` source files compiled to `program.wasm`). Do not rewrite or regress Worker business logic back into TypeScript or JavaScript; keep TypeScript/JavaScript strictly limited to the minimal Cloudflare Worker / WASI runtime bridge and build/test tooling.

- **In Blasto:** routes, redirects, headers and cache policy, language negotiation and page translation, the closed signup, billing and waitlist answers, error codes and statuses, update rules, and blog post names, order, sizes, summaries and output checks (`blasto/posts.blasto`). Each area has a module in `blasto/`, imported by `blasto/main.blasto`.
- **In JavaScript, I/O only:** `edge.mjs` (assets, bindings, `request.cf` and the clock), `i18n/site.mjs` and `i18n/datetime.mjs` (catalog loading and `Intl` labels), `updates.mjs` and `posts.mjs` (reading files), `blasto/blasto-runtime.mjs` (WASI bridge).
- A shim gathers input, asks Blasto through `decide` or `invoke`, then performs the answer. A new limit, validation rule, status, error code or header value in a shim is a regression. Add it to a `.blasto` module with a `test(...)` in `blasto/main.blasto`. Reject any change that moves such a rule into TypeScript or JavaScript, even temporarily. The Worker has no secrets and calls no other service.
- `i18n/browser-languages.mjs`, `public/` and `demo-worker.js` run in the browser, not the Worker. `test-i18n.mjs` keeps the browser language rules equal to the Blasto ones.
- After changing `blasto/`, run `node scripts/build-blasto.mjs --test-only` and `node scripts/build-blasto.mjs`, then commit the source with `generated/blasto/program.wasm` and `SHA256SUMS`. The `.blastospec` files in [spec/](spec/README.md) define the required behavior. Follow [routes](spec/routes.blastospec), [closed-api](spec/closed-api.blastospec), [greeting](spec/greeting.blastospec), [i18n](spec/i18n.blastospec) and [deployment](spec/deployment.blastospec) for Worker changes.
