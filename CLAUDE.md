# CLAUDE.md · blastoinc/website

## Purpose
Unified private marketing website for **Blasto Inc** (`https://blasto.dev`), written in the **Blasto programming language** and served via **Cloudflare Workers** (`edge.mjs` + `wrangler.jsonc`).

## Architecture & Routes
Single domain `blasto.dev` with clean path-based routes (no separate marketing subdomains per product):
- `/` (`home.blasto`) · Flagship Blasto Inc ecosystem home (Vibe -> Bots -> Pulse -> Core -> Node -> Blasto language)
- `/pulse/` (`pulse.blasto`) · Blasto Pulse & `pulse-mobile`
- `/vibe/` (`vibe.blasto`) · Blasto Vibe & `vibe-mobile`
- `/bots/` (`bots.blasto`) · Blasto Bots & `bots-mobile`
- `/core/` (`core.blasto`) · Blasto Core model choice, recovery and account email
- `/node/` (`node.blasto`) · Blasto Node desktop app and command line
- `/app-forge/` (`app-forge.blasto`) · Blasto Forge CLI tool and local desktop app.
- `/blasto/` (`blasto.blasto`) · Blasto programming language, specs, benchmarks & live WASM demos
- `/pricing/` (`pricing.blasto`) · 3-product plans, bundles, and trials
- `/es/...` · Spanish version of every page. `i18n/site.mjs` renders it from the English asset. The path alone selects the language, and `?lang=` redirects to the matching path. Write internal links without `/es`. The Worker adds it.
- `/download/` (`download.blasto`) · Desktop app downloads. `releases.blasto` lists the apps that are public. Follow [spec/downloads.blastospec](spec/downloads.blastospec).
- `/blog/`, `/updates/`, `/videos/`, `/cloudflare/`, `/contact/`, `/404.html`, and `/api/greeting`

## Hard Rules
- **Blasto Language:** Keep all pages written in `.blasto` importing shared chrome from `navigation.blasto` with inline `test(...)` checks.
- **Branding:** Use consistent Blasto Inc branding (`Blasto`, `Blasto Core`, `Blasto Pulse`, `Blasto Vibe`, `Blasto Bots`, `Blasto Inc`, `blastoinc`, `blasto.dev`). Warm Blasto palette (`#f7f6f2` / `#fffefa` / `#ad4828` light, `#1f1e1d` / `#282725` / `#f29a75` dark). Never include `blasto333` or legacy `foreman` branding in user-facing surfaces.
- Blasto Core, Blasto Vibe, Blasto Pulse and Blasto Bots each ship version-specific Help & Docs. Keep documentation out of the public build and navigation.
- **Videos:** Never embed YouTube iframes. All videos must be self-hosted ad-free MP4 files (e.g. `/blasto.mp4`).
- **CI First:** Run full Blasto builds and test suites in GitHub Actions (`.github/workflows/ci.yml`). Keep PRs ready for review and wait for bot reviews before merging.

## Internationalization
- Every PR must localize all new user-facing copy in both en and es under i18n/locales. Keep Blasto fallback text aligned with en.json and maintain 100% key and placeholder parity.
- Use i18n/datetime.mjs for all displayed dates and times. Never hardcode English formats or show raw ISO values. Preserve machine timestamps and additive-only APIs.
- Follow spec/i18n.blastospec and run `node test-i18n.mjs` before review.

## Signup and billing

Keep `/signup/`, `/trial/`, `/signup/success/` and `/signup/cancel/` synchronized with the bilingual signup module. Keep credentials and prices server-side in the billing integration. Verify `/api/billing/*`, `/api/signup/*` and `/api/webhooks/stripe` with `node test-signup.mjs`. Follow [Stripe signup](docs/STRIPE_SIGNUP.md) for direct trial provisioning and signed Checkout fulfillment.

## Customer installation

Customers install the whole stack with the separate installer in `blastoinc/stack-installer`, as a GUI or a CLI, on Cloudflare or on-premise. They sign in through the browser and need to know at most their domain. The installer handles licenses, keys and the database. Blasto Node installs compute and the AI worker, also as a GUI or a CLI. Never ask customers to paste keys, and never host the installer GUI on this website. Keep [docs/INSTALL.md](docs/INSTALL.md) in step with the installer. The website shows only the short note in deployment.blasto.

## Deployment and licensing

Public pages describe what Blasto does for customers, never how the platform
is built or hosted. Keep deployment.blasto and both catalogs aligned with
spec/deployment.blastospec, which lists the terms to leave out. The open-source
Blasto language may be discussed and linked anywhere. DEPLOYMENT.md lists the
runtime checks for operators. Preserve strict
Ed25519 license enforcement in all product runtimes. Never present
`--no-worker` as a licensing exception. Keep Worker source map uploads
disabled and signing keys outside the repository. Follow LICENSE.
Follow the compiled-only distribution invariant in spec/deployment.blastospec
for every deploy. See [spec/README.md](spec/README.md) for the other rule files.

## Database

`node setup.mjs` sets `BLASTO_DATABASE` to `hyperdrive` (MySQL, recommended) or `d1` in `wrangler.jsonc`. Keep both backends in `database.mjs` and both schemas under `migrations/` equivalent, and check them with `node test-database.mjs` in CI. Leave `BLASTO_DATABASE` unset for existing `BILLING_KV` installs. Keep `mysql2` out of `edge.mjs`.

## Invite-only access

Link early access requests to `/#waitlist` or `/contact/#waitlist`. Invite holders use `/signup/` with an optional plan query. Existing trial and Stripe routes remain available. Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries.

Set the same `BLASTO_INVITE_SERVICE_SECRET` Worker secret on Admin and the website. Keep it out of client assets. For offline development or CI only, `BLASTO_INVITE_CODES` accepts a comma-separated allowlist instead of calling the invite service. It logs one warning per isolate and does not track uses. Leave it unset in production.

The bilingual form posts JSON to `/api/v1/waitlist`. The Worker validates name and email, accepts optional company and use_case, and forwards the page language and source `website` to the same path on Admin. Set `ADMIN_API_URL` or `BLASTO_ADMIN_URL` in that order of precedence. The default is `https://admin.blasto.dev`. Admin owns pending requests and operator alerts. Forward without browser Origin or credentials and avoid automatic retries. Admin alerts once per normalized email until deletion.

## Language Requirement (Blasto Only)
All Cloudflare Worker application logic in this repository must stay written in the **Blasto programming language** (`.blasto` source files compiled to `program.wasm`). Do not rewrite or regress Worker business logic back into TypeScript or JavaScript; keep TypeScript/JavaScript strictly limited to the minimal Cloudflare Worker / WASI runtime bridge and build/test tooling.

- **In Blasto:** routes, redirects, headers and cache policy, language negotiation and page translation, prices, promos, trials, signup and waitlist validation, email canonicalization, phone checks, Turnstile rules, invite answers, rate limits, every Stripe request (`blasto/stripe.blasto`), Twilio Lookup and Verify request shapes (`blasto/identity.blasto`), license requests, webhook decisions and license links, error codes and statuses, update rules, and blog post names, order, sizes, summaries and output checks (`blasto/posts.blasto`). Each area has a module in `blasto/`, imported by `blasto/main.blasto`.
- **In JavaScript, I/O only:** `edge.mjs` (assets, bindings, `fetch`), `billing-api.mjs` (Stripe, Twilio and Admin `fetch`, WebCrypto HMAC and hashing, `request.cf`, per-isolate maps), `database.mjs` (storage), `turnstile.mjs` (Siteverify `fetch`), `i18n/site.mjs` and `i18n/datetime.mjs` (catalog loading and `Intl` labels), `updates.mjs` and `posts.mjs` (reading files), `blasto/blasto-runtime.mjs` (WASI bridge).
- A shim gathers input, asks Blasto through `decide` or `invoke`, then performs the answer. A new price, limit, validation rule, status, error code or header value in a shim is a regression. Add it to a `.blasto` module with a `test(...)` in `blasto/main.blasto`. Reject any change that moves such a rule into TypeScript or JavaScript, even temporarily. When a host call fails, the shim passes on the missing result and Blasto chooses the error. Secrets stay in the shim and never cross into Blasto.
- `i18n/browser-languages.mjs`, `public/` and `demo-worker.js` run in the browser, not the Worker. `test-i18n.mjs` keeps the browser language rules equal to the Blasto ones.
- After changing `blasto/`, run `node scripts/build-blasto.mjs --test-only` and `node scripts/build-blasto.mjs`, then commit the source with `generated/blasto/program.wasm` and `SHA256SUMS`. The `.blastospec` files in [spec/](spec/README.md) define the required behavior. Follow [signup-billing](spec/signup-billing.blastospec), [free-premium](spec/free-premium.blastospec), [waitlist](spec/waitlist.blastospec), [greeting](spec/greeting.blastospec), [i18n](spec/i18n.blastospec) and [deployment](spec/deployment.blastospec) for Worker changes.
