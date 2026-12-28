# Site architecture

Each request for a page resolves to a static asset. The build runs Blasto ahead of time, including the examples that depend on the seat calculation. Shared navigation, page framing and cards live in [navigation.blasto](navigation.blasto). The header menu has five items, with product pages grouped under Products. `public/nav.js` opens and closes that group. The footer groups site links, the alternate language link and the theme controls. [sample.blasto](sample.blasto) renders the restaurant task selector. The radio controls use CSS.

| URL | Blasto source | Input |
| --- | --- | --- |
| `/` | home.blasto | Four-length Blasto Inc video player, then Vibe, Bots and the rest of the ecosystem, plus the Command Center walkthrough. Screenshots in public/screenshots |
| `/videos/` | videos.blasto | Same four-length player, chapter seeking on the 12m 09s deep dive, and a categorized walkthrough catalog |
| `/pulse/`, `/vibe/`, `/bots/`, `/core/`, `/node/`, `/app-forge/`, `/os/`, `/pricing/` | Matching root filename | Product details, plan coverage and the matching product walkthrough. |
| `/signup/`, `/trial/`, success and cancel | signup-form.blasto, signup-success.blasto, signup-cancel.blasto | Shared bilingual form with an optional managed quote, invitation and receipt |
| `/api/billing/cloud-quote`, `/api/billing/cloud-upgrade`, `/api/signup/cloud-status` | blasto/edge.blasto, blasto/cloud.blasto, blasto/signup.blasto, blasto/webhook.blasto | Server-side Admin bridge for quotes, trial conversion, verified payments and private status. Never provision resources from a browser. |
| `/download/` | download.blasto, releases.blasto | Desktop app downloads. Only the apps listed as released appear |
| `/blasto/` | blasto.blasto | Language showcase, tour rule and installers |
| `/blasto/intake/` | intake.blasto | Standalone bug and feature processing with open-source Blasto. |
| `/blasto/guide/` | guide.blasto, guide-examples.blasto, data/blasto-reference.json | Language guide. `public/guide.js` runs the copy buttons and reference search. `scripts/sync-blasto-guide.mjs` refreshes the compiler catalog |
| `/blasto/guide.md`, `/llms.txt` | Static Markdown and text in public | The same guide and a site index for AI agents |
| `/blog/`, `/blog/the-last-table/` | blog.blasto | Post summaries and reviewed D1 export |
| `/blog/<slug>/` | post.blasto | Dated JSON in blog/posts |
| `/updates/`, `/updates/YYYY-MM-DD/`, `/updates/feed.xml` | updates.blasto | updates.json |
| `/cloudflare/`, `/contact/` | cloudflare.blasto, contact.blasto | Static guides |
| `/es/<path>` | Same source as `/<path>` | Spanish version of every page above, rendered by i18n/site.mjs |
| Unknown paths | missing.blasto | public/404.html |
| `/api/greeting` | greeting.blasto | Worker UTC hour |

Blasto Core, Blasto Vibe, Blasto Pulse and Blasto Bots each ship version-specific Help & Docs. Keep that product documentation out of the public build and navigation. The open-source language guide at `/blasto/guide/` is public. When you change it, update `public/blasto/guide.md` too. Refresh the complete CLI, standard library, builtins and error reference with `node scripts/sync-blasto-guide.mjs`. `test-guide.mjs` runs the tutorial programs and checks that both copies match. Requests under `/docs` and `/es/docs` use the standard localized 404 from the ASSETS binding. The repository’s `docs/` directory contains internal setup notes only.

## Appearance

Every Blasto page starts with `document_start` from `navigation.blasto`. It loads
the blocking theme script before the stylesheets so the initial palette respects
the shared cookie, local preference or operating system. `public/nav.js` initializes
the System, Light and Dark buttons in the footer. The System button also shows
the current operating system theme. The mobile sheet contains the same menu as
the desktop header. Preferences stay in the footer at every screen width.

[Blasto UI 2.2.0](spec/visual-refresh.blastospec) is vendored in `public/ui/` from
`blastoinc/branding/ui`. The CSS includes the entire brand token sheet. On upgrade,
copy the version, JavaScript and CSS together, normalizing punctuation in the two
CSS header comments. Save the body of `theme-head-snippet.html` as `theme-head.js`
to keep the site compatible with its external script policy. Keep overrides in
`public/styles.css` and page styles. The Latin variable fonts are self-hosted
Fontsource distributions with their licenses in `public/fonts/`.

## Build boundaries

- `paths.mjs` keeps site outputs separate from the public compiler checkout. `build-site.mjs` writes route indexes and the RSS feed. The optional `--blog-stdin` mode requires bytes matching the reviewed export.
- `build-demos.mjs` compiles hello, gate and cart to WebAssembly and records the native answers. The browser uses `app.js` and `runner.js` to launch dedicated workers. Keep the restrictive worker policy in `public/_headers`.
- `scripts/build-blasto.mjs` compiles `blasto/main.blasto` and the modules it imports to `generated/blasto/program.wasm`. The program decides routes, redirects, response headers, language negotiation, page translation, prices, promos, trials, validation, invite and Turnstile rules, rate limits, Stripe and license requests, webhook actions, blog post rules and error replies. Each WASI Preview 1 call gets fresh memory and only the supplied arguments. Workers import the static module and Node loads the same bytes through the conditional import in `blasto/package.json`. JavaScript handles HTTP, credentials, cryptography, `Intl` date labels and persistence. `facts` in `blasto/blasto-runtime.mjs` flattens untrusted JSON into typed text entries using the shapes that Blasto declares.
- `build-edge.mjs` checks the generated greeting route and keeps the Worker module under `generated/`, outside the static directory. The adapter in `edge.mjs` supplies server time and delegates billing to billing-api.mjs. It forwards remaining paths to the ASSETS binding.
- `videos.blasto` builds `/videos/`. The four current MP4s stream from videos.blasto.dev. Short and Medium posters and English captions live in `public/videos`. Long and Extra Long posters and English captions load from videos.blasto.dev. The player uses `crossorigin="anonymous"` so those hosted caption tracks render. Hash links `#short`, `#medium`, `#long` and `#extra-long` select the matching tab. Product pages and the homepage Command Center section embed the matching walkthrough from videos.blasto.dev. `/videos/` also lists those walkthroughs in a categorized catalog.
- When adding a page, add its Blasto tests, include it in the renderer and site checks, then update the shared navigation and live verification list. Store prices in the pricing page only once approved.

## Languages and publication dates

Blasto renders the English fallback. The Worker serves English on unprefixed paths and Spanish under `/es/`, regardless of cookies or `Accept-Language`. For a Spanish page it fetches the matching English asset, translates the page and prefixes internal page links. `localizedPage` in `i18n/site.mjs` passes the page to `blasto/pages.blasto`, which translates it and builds the alternate language link in the footer, canonical URL and hreflang links. It keeps other query parameters on the alternate link. Legacy `?lang=` links redirect to the matching path when a change is needed. `verify-live.mjs` uses the same renderer to predict the deployed bytes.

Before styles load, [public/lang.js](public/lang.js) checks an unprefixed page for a saved choice. Otherwise it checks the first supported entry in `navigator.languages`, falling back to `navigator.language`. Spanish sends the browser to the corresponding `/es/` URL via `location.replace`, preserving the query and fragment. Automatic detection sets only a tab session flag. Explicit Spanish paths, supported `?lang=` selections, crawlers, files and API paths skip detection.

The footer offers Español on English pages and English on Spanish pages, even without JavaScript. With scripts enabled, clicking the link preserves the current fragment, including video selections, and saves the choice in `blasto.lang_preference` in local storage and the `blasto_lang_preference` cookie. The signup selector follows the same link. When both stores are blocked the English link uses `?lang=en` to avoid immediately switching back.

Keep complete Blasto text nodes in sync with the unique English values in `i18n/locales/en.json`. The Worker looks up their Spanish equivalents by key. Keep markup outside translations. Use `<time datetime="…"></time>` for blog dates and wall times. The build and Worker fill labels using `i18n/datetime.mjs`. Browsers cannot load the Worker program, so `build-site.mjs` publishes `i18n/browser-languages.mjs` as `/i18n/languages.mjs`. Updates retain their New York publication day and RFC feed date. Run `node test-i18n.mjs` without the compiler.

## Signup

The Blasto routes `/signup/`, `/trial/`, `/signup/success/` and `/signup/cancel/` use signup-form.blasto and external bilingual assets. The Worker serves `/api/billing/plans`, `/api/billing/portal` and `/api/signup/{trial,checkout,invoice,status}`. Public waitlist, trial, Checkout, invoice and portal posts require Cloudflare Turnstile. No-card trials provision directly with Blasto Admin. Stripe fulfillment requires signed events at `/api/webhooks/stripe`. [database.mjs](database.mjs) stores billing records in Hyperdrive with MySQL or D1, selected by `BLASTO_DATABASE`, and falls back to `BILLING_KV` when it is unset. The MySQL driver loads only through the `hyperdrive/index.mjs` entry. See [database setup](docs/SETUP.md#database) and [configuration and state boundaries](docs/STRIPE_SIGNUP.md).

## Install note

[deployment.blasto](deployment.blasto) renders a short install note and a short
storage note on Home, Core and Node. The storage note says files can stay on
the customer's own computer out of the box, or be split across optional storage
computers with automatic load balancing. Public pages leave out platform
architecture. The [deployment contract](spec/deployment.blastospec) lists the
terms the site tests reject.

The note describes the separate installer in `blastoinc/stack-installer`,
which runs on the customer's computer as a GUI or a CLI. This site neither hosts
nor embeds it. The [customer install guide](docs/INSTALL.md) has the
full steps. [Deployment](DEPLOYMENT.md#product-deployment-options) lists the runtime
checks underneath the installer.

Each product runtime enforces strict Ed25519 verification of signed commercial
entitlements before enabling licensed operations. Fail closed on verification
or entitlement errors. The marketing pages and checkout redirects cannot
authorize product access. See [deployment checks](DEPLOYMENT.md).

Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries. See [invite configuration](docs/SETUP.md#invite-only-signup).
