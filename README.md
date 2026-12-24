# Blasto Inc website

This private repository builds [blasto.dev](https://blasto.dev/). Blasto programs produce the HTML. Node scripts supply reviewed inputs and package the site for Cloudflare Workers.

See the [route and architecture guide](ARCHITECTURE.md), [deployment guide](DEPLOYMENT.md) and [example specifications](spec/README.md).

## Local build

Use Node 24, Git and Rust 1.88.0 with rustup. Run these commands from the site root. The public checkout supplies the CLI, example programs and WASI test harness.

```sh
git clone --depth 1 --branch main https://github.com/blastoinc/blasto.git .blasto
rustup toolchain install 1.88.0 --target wasm32-wasip1
export RUSTUP_TOOLCHAIN=1.88.0
cargo build --release --locked --manifest-path .blasto/Cargo.toml --bin blasto
node build-edge.mjs
node test-edge.mjs
node test-signup.mjs
node test-turnstile.mjs
node build-demos.mjs
node test-demos.mjs
node build-site.mjs
node test-site.mjs
node test-pages.mjs
npx --yes wrangler@4.176.0 deploy --dry-run --config wrangler.jsonc
```

To reuse a checkout, set `BLASTO_TOOLCHAIN` to its path and optionally set `BLASTO_BIN` to the release executable. Relative overrides resolve from this repository. A binary alone cannot supply the example programs.

Preview with `npx --yes wrangler@4.176.0 dev --local`. Check the four-length video player on the homepage and `/videos/`, the seat selector and live programs on `/blasto/`, the Vibe task selector and the greeting on `/cloudflare/`. For the cart, change quantity to zero and confirm the displayed total changes to zero.

Pushes and pull requests run the same checks in GitHub Actions. Keep authored assets in `public/` and commit the Blasto sources for generated pages.

## Self-service billing

Start a no-card trial at `/trial/` or subscribe at `/signup/`. Checkout returns to `/signup/success/` or `/signup/cancel/`. See [Stripe signup](docs/STRIPE_SIGNUP.md) for the billing, signup and webhook APIs, preview modes and production configuration.

Run `node setup.mjs` to choose where billing records live. It recommends Hyperdrive with MySQL and also supports D1. See [Database](docs/SETUP.md#database).

## Where Blasto runs

Customers install the whole stack on Cloudflare or on-premise with the separate
stack installer. They sign in through the browser and need to know at most their
domain. See the [customer install guide](docs/INSTALL.md),
[deployment options](DEPLOYMENT.md#product-deployment-options) and the
[BlastoSpec v7 contract](spec/deployment.blastospec). All three product
paths require strict Ed25519 license verification. This private website is
covered by the [commercial license](LICENSE).

## Invite-only access

Link early access requests to `/#waitlist` or `/contact/#waitlist`. Invite holders use `/signup/` with an optional plan query. Existing trial and Stripe routes remain available. Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries.

Set the same `BLASTO_INVITE_SERVICE_SECRET` Worker secret on Admin and the website. Keep it out of client assets. For offline development or CI only, `BLASTO_INVITE_CODES` accepts a comma-separated allowlist instead of calling the invite service. It logs one warning per isolate and does not track uses. Leave it unset in production.

The bilingual form posts JSON to `/api/v1/waitlist`. The Worker validates name and email, accepts optional company and use_case, requires a Turnstile token, and forwards the page language and source `website` to the same path on Admin. Set `ADMIN_API_URL` or `BLASTO_ADMIN_URL` in that order of precedence. The default is `https://admin.blasto.dev`. Admin owns pending requests and operator alerts. Forward without browser Origin or credentials and avoid automatic retries. Admin alerts once per normalized email until deletion.
