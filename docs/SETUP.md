# Blasto Website Setup Guide

`blastoinc/website` builds and deploys the unified **Blasto Inc** marketing site at `https://blasto.dev`, written in the **Blasto programming language** and deployed on **Cloudflare Workers** with static assets.

This guide is for people who build and deploy blasto.dev. Customers installing Blasto products use the stack installer. See [Install Blasto](INSTALL.md).

## Managed pilot

Leave the pilot off in local development. To exercise it, run the offline cases in `node test-signup.mjs`. They supply an in-memory Admin fixture and simulated payment responses. For rollout, use the [Cloud configuration and recovery procedure](STRIPE_SIGNUP.md#blasto-cloud). No customer DNS record, database password or operator secret belongs in the website.

## Prerequisites
- Node.js 24+ (or 22+)
- Git and Rust 1.88.0 via `rustup` with the `wasm32-wasip1` target
- Cloudflare API token (`CLOUDFLARE_API_TOKEN`) for production deploys via `deploy.mjs`

## Local Build & Verification

The Worker ships precompiled. See [Worker development](../README.md#worker-development) to test or rebuild its policy with Blasto 0.8.0. The following steps use the site’s 0.6.0 examples.

1. Clone the public Blasto repository for its examples. On Linux x64 use the published compiler and checksum pinned in [the build action](../.github/actions/build/action.yml).
   ```sh
   git init .blasto
   git -C .blasto fetch --depth 1 https://github.com/blastoinc/blasto.git d8a2137686c0390c8759579bb8550ff1898ffc59
   git -C .blasto checkout --detach FETCH_HEAD
   rustup toolchain install 1.88.0 --target wasm32-wasip1
   export RUSTUP_TOOLCHAIN=1.88.0
   mkdir -p .blasto/target/release
   curl --fail --location --retry 3 https://github.com/blastoinc/blasto/releases/download/v0.8.0/blasto-0.8.0-linux-x64.tar.gz -o .blasto/blasto.tgz
   echo "9d486d8cab8952cda69fd4617a9a60959adf794c836b388c3fc2ce67ff940a3a  .blasto/blasto.tgz" | sha256sum -c
   tar -xzf .blasto/blasto.tgz -C .blasto/target/release blasto
   ```
   Or reuse an existing checkout with `BLASTO_TOOLCHAIN=/path/to/blasto` and optionally `BLASTO_BIN=/path/to/blasto`.
2. Build the Cloudflare Worker greeting endpoint, WebAssembly demos, and all Blasto-compiled HTML routes:
   ```sh
   node test-i18n.mjs
   npm ci --ignore-scripts --prefix hyperdrive
   node scripts/build-blasto.mjs --check
   git ls-files -z '*.js' '*.mjs' | xargs -0 -n1 node --check
   node build-edge.mjs
   node test-edge.mjs
   node test-signup.mjs
   node test-turnstile.mjs
   node build-demos.mjs
   node test-demos.mjs
   node build-site.mjs
   node test-site.mjs
   node test-pages.mjs
   ```
3. With [Playwright and Chromium](../spec/README.md#the-cart-runs-in-your-browser) available, run `node test-cart-browser.mjs` and `node test-ui-browser.mjs`. Both use the local build. The UI suite verifies browser language detection, the footer preferences and their contrast, and checks for overflow in English and Spanish.
4. Dry-run Cloudflare Workers packaging:
   ```sh
   npx --yes wrangler@4.176.0 deploy --dry-run --config wrangler.jsonc
   ```

## Database

These steps configure this website only. The stack installer sets up the database for customers. See [Install Blasto](INSTALL.md#4-choose-a-database).

Signup and billing store subscription to license links, revocation markers, processed Stripe event IDs and redeemed invites. Run setup to choose where they live:

```sh
node setup.mjs
```

| `BLASTO_DATABASE` | Backend | Binding | Worker entry |
| --- | --- | --- | --- |
| `hyperdrive` | Hyperdrive with MySQL. **Recommended** because it is more reliable than D1. | `HYPERDRIVE` | `hyperdrive/index.mjs` |
| `d1` | Cloudflare D1. Supported and fine for many cases. | `DB` | `edge.mjs` |
| Unset | Existing installs. Uses the optional `BILLING_KV` binding, or memory in each isolate without it. | `BILLING_KV` | `edge.mjs` |

Setup asks for the choice and the resource ID, prints the command that creates the resource, and updates `wrangler.jsonc`. It creates nothing in Cloudflare. If Wrangler offers to add the new binding to your config, decline and let setup do it. For automation, pass both answers:

```sh
node setup.mjs --database hyperdrive --id <hyperdrive-id>
node setup.mjs --database d1 --id <database-id>
```

Then create the table before deploying.

For Hyperdrive with MySQL, install the driver and apply the MySQL schema:

```sh
npm ci --prefix hyperdrive
mysql --host HOST --user USER --password DATABASE < migrations/mysql/0001_billing_records.sql
```

Create the Hyperdrive configuration with `--caching-disabled`, as printed by setup. Hyperdrive otherwise caches reads for 60 seconds, so a repeated Stripe event could look new.

For D1, apply the D1 schema:

```sh
npx --yes wrangler@4.176.0 d1 migrations apply blasto-website --remote
```

Commit `wrangler.jsonc` after setup. The IDs are not credentials. The MySQL password stays in Hyperdrive. A selected database with a missing binding or table makes webhooks return an error so Stripe retries them.

**Moving from `BILLING_KV`:** keep its binding in `wrangler.jsonc`. New records go to the selected database, and links that exist only in KV are still read from there. Moving between D1 and MySQL needs a copy of the `billing_records` table, which has the same columns in both.

For local development, `wrangler dev` provides D1 after `d1 migrations apply blasto-website --local`. For Hyperdrive, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in your shell to a local MySQL URL.

## Production Deployment
Start the **Deploy to production** workflow (`.github/workflows/deploy.yml`) in GitHub Actions once `CLOUDFLARE_API_TOKEN` is configured in repository secrets.

## Turnstile bot protection

Public forms on blasto.dev require Cloudflare Turnstile. Set `TURNSTILE_SITE_KEY` as a plain Worker var and `TURNSTILE_SECRET_KEY` as a Worker secret. Keep the secret out of client assets and git. Optional `TURNSTILE_HOSTNAMES` adds comma-separated hostnames to the default allowlist of `blasto.dev` and `www.blasto.dev`.

```sh
npx --yes wrangler@4.176.0 secret put TURNSTILE_SECRET_KEY
```

The Worker injects the site key into each `.cf-turnstile` widget. POST `/api/v1/waitlist`, `/api/signup/trial`, `/api/signup/checkout` and public `/api/billing/portal` verify `cf-turnstile-response` with Cloudflare siteverify before Admin or Stripe. Missing keys return 503. A missing token returns 400. A failed check, wrong action or unexpected hostname returns 403. Trusted portal calls with `BLASTO_PORTAL_API_KEY` skip the widget. Stripe webhooks stay on signature checks.

## Invite-only signup

Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries.

Set the same `BLASTO_INVITE_SERVICE_SECRET` Worker secret on Admin and the website. Keep it out of client assets. For offline development or CI only, `BLASTO_INVITE_CODES` accepts a comma-separated allowlist instead of calling the invite service. It logs one warning per isolate and does not track uses. Leave it unset in production.

Invite and waitlist requests use `ADMIN_API_URL`, then `BLASTO_ADMIN_URL`, then `https://admin.blasto.dev`. Configure license provisioning separately as described in [Stripe signup](STRIPE_SIGNUP.md). Waitlist CORS permits https://blasto.dev and https://www.blasto.dev plus exact origins listed in comma-separated `ALLOWED_ORIGINS`. The Worker omits Origin when forwarding to Admin.
