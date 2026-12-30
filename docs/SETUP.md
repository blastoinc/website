# Blasto Website Setup Guide

`blastoinc/website` builds and deploys the unified **Blasto Inc** marketing site at `https://blasto.dev`, written in the **Blasto programming language** and deployed on **Cloudflare Workers** with static assets.

This guide is for people who build and deploy blasto.dev. To install Blasto products, see [Install Blasto](INSTALL.md).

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
   node scripts/build-blasto.mjs --check
   git ls-files -z '*.js' '*.mjs' | xargs -0 -n1 node --check
   node build-edge.mjs
   node test-edge.mjs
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

## Production Deployment
Start the **Deploy to production** workflow (`.github/workflows/deploy.yml`) in GitHub Actions once `CLOUDFLARE_API_TOKEN` is configured in repository secrets. Read [the steps before the first deploy without billing](../DEPLOYMENT.md#before-the-first-deploy-without-billing) first.

The Worker needs no database, variables or secrets.
