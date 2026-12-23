# Site architecture

Each request for a page resolves to a static asset. The build runs Blasto ahead of time, including the examples that depend on the seat calculation. Shared navigation, page framing and cards live in [navigation.blasto](navigation.blasto). [sample.blasto](sample.blasto) renders the restaurant task selector. The radio controls use CSS.

| URL | Blasto source | Input |
| --- | --- | --- |
| `/` | home.blasto | Ecosystem overview and short promo |
| `/pulse/`, `/vibe/`, `/bots/`, `/core/`, `/pricing/` | Matching root filename | Product details and plan coverage |
| `/blasto/` | blasto.blasto | Language showcase, tour rule and installers |
| `/blog/`, `/blog/the-last-table/` | blog.blasto | Post summaries and reviewed D1 export |
| `/blog/<slug>/` | post.blasto | Dated JSON in blog/posts |
| `/updates/`, `/updates/YYYY-MM-DD/`, `/updates/feed.xml` | updates.blasto | updates.json |
| `/cloudflare/`, `/contact/` | cloudflare.blasto, contact.blasto | Static guides |
| `/videos/` | videos.blasto | English and Spanish cuts. MP4s on videos.blasto.dev, posters and captions in public/videos |
| Unknown paths | missing.blasto | public/404.html |
| `/api/greeting` | greeting.blasto | Worker UTC hour |

Blasto Core, Blasto Vibe, Blasto Pulse and Blasto Bots each ship version-specific Help & Docs. Keep documentation out of the public build and navigation. Requests under `/docs` and `/es/docs` use the standard localized 404 from the ASSETS binding. The repository’s `docs/` directory contains internal setup notes only.

## Build boundaries

- `paths.mjs` keeps site outputs separate from the public compiler checkout. `build-site.mjs` writes route indexes and the RSS feed. The optional `--blog-stdin` mode requires bytes matching the reviewed export.
- `build-demos.mjs` compiles hello, gate and cart to WebAssembly and records the native answers. The browser uses `app.js` and `runner.js` to launch dedicated workers. Keep the restrictive worker policy in `public/_headers`.
- `build-edge.mjs` checks the generated greeting route and keeps the Worker module under `generated/`, outside the static directory. The adapter in `edge.mjs` supplies server time and delegates billing to billing-api.mjs. It forwards remaining paths to the ASSETS binding.
- When adding a page, add its Blasto tests, include it in the renderer and site checks, then update the shared navigation and live verification list. Store prices in the pricing page only once approved.

## Languages and publication dates

Blasto renders the English fallback. The Worker selects a language from `?lang=`, the saved `lang` cookie or the browser's weighted `Accept-Language` header, in that order. Header links reload the current path with the selected language. The Worker varies HTML by language and passes other assets through unchanged.

Keep complete Blasto text nodes in sync with the unique English values in `i18n/locales/en.json`. The Worker looks up their Spanish equivalents by key. Keep markup outside translations. Use `<time datetime="…"></time>` for blog dates and wall times. The build and Worker fill labels using `i18n/datetime.mjs`. Updates retain their New York publication day and RFC feed date. Run `node test-i18n.mjs` without the compiler.

## Signup

The Blasto routes `/signup/`, `/trial/`, `/signup/success/` and `/signup/cancel/` use signup-form.blasto and external bilingual assets. The Worker serves `/api/billing/plans`, `/api/billing/portal` and `/api/signup/{trial,checkout,status}`. No-card trials provision directly with Blasto Admin. Stripe fulfillment requires signed events at `/api/webhooks/stripe`. See [configuration and state boundaries](docs/STRIPE_SIGNUP.md).

## Deployment comparison

[deployment.blasto](deployment.blasto) renders the full comparison on Home,
Core, Node and the Cloudflare guide. Pricing, Pulse, Vibe and Bots use its
summary link. Replace the decorative self-hosted and local preview contents
with reviewed assets under public. Remove aria-hidden and localize alt text
if the screenshots convey additional information.

Cloudflare Workers serve the global edge path. Self-hosted Docker or Node.js
on a VPS, AWS or Kubernetes uses independent database, file and SMTP adapters
without Cloudflare. One-click local install uses loopback HTTP or Caddy HTTPS
and registers a local worker unless given `--no-worker`.

Each product runtime enforces strict Ed25519 verification of signed commercial
entitlements before enabling licensed operations. Fail closed on verification
or entitlement errors. The marketing pages and checkout redirects cannot
authorize product access. See [deployment checks](DEPLOYMENT.md).

Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries. See [invite configuration](docs/SETUP.md#invite-only-signup).
