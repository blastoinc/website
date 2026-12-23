# Blasto Website Setup Guide

`blastoinc/website` builds and deploys the unified **Blasto Inc** marketing site at `https://blasto.dev`, written in the **Blasto programming language** and deployed on **Cloudflare Workers** with static assets.

## Prerequisites
- Node.js 24+ (or 22+)
- Git and Rust 1.88.0 via `rustup` with the `wasm32-wasip1` target
- Cloudflare API token (`CLOUDFLARE_API_TOKEN`) for production deploys via `deploy.mjs`

## Local Build & Verification
1. Clone `blastoinc/blasto` (the public Blasto compiler repository):
   ```sh
   git clone --depth 1 --branch main https://github.com/blastoinc/blasto.git .blasto
   rustup toolchain install 1.88.0 --target wasm32-wasip1
   export RUSTUP_TOOLCHAIN=1.88.0
   cargo build --release --locked --manifest-path .blasto/Cargo.toml --bin blasto
   ```
   Or reuse an existing checkout with `BLASTO_TOOLCHAIN=/path/to/blasto` and optionally `BLASTO_BIN=/path/to/blasto`.
2. Build the Cloudflare Worker greeting endpoint, WebAssembly demos, and all Blasto-compiled HTML routes:
   ```sh
   node build-edge.mjs
   node test-edge.mjs
   node build-demos.mjs
   node test-demos.mjs
   node build-site.mjs
   node test-site.mjs
   node test-pages.mjs
   ```
3. Dry-run Cloudflare Workers packaging:
   ```sh
   npx --yes wrangler@4.176.0 deploy --dry-run --config wrangler.jsonc
   ```

## Production Deployment
Trigger the **Deploy blasto.dev** workflow (`.github/workflows/deploy.yml`) via `workflow_dispatch` with `publish: true` once `CLOUDFLARE_API_TOKEN` is configured in repository secrets.

## Invite-only signup

Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries.

Set the same `BLASTO_INVITE_SERVICE_SECRET` Worker secret on Admin and the website. Keep it out of client assets. For offline development or CI only, `BLASTO_INVITE_CODES` accepts a comma-separated allowlist instead of calling the invite service. It logs one warning per isolate and does not track uses. Leave it unset in production.

Invite and waitlist requests use `ADMIN_API_URL`, then `BLASTO_ADMIN_URL`, then `https://admin.blasto.dev`. Configure license provisioning separately as described in [Stripe signup](STRIPE_SIGNUP.md). Waitlist CORS permits https://blasto.dev and https://www.blasto.dev plus exact origins listed in comma-separated `ALLOWED_ORIGINS`. The Worker omits Origin when forwarding to Admin.
