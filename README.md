# Blasto Inc website

This private repository builds [blasto.dev](https://blasto.dev/). Blasto programs produce the HTML. Node scripts supply reviewed inputs and package the site for Cloudflare Workers.

See the [route and architecture guide](ARCHITECTURE.md), [deployment guide](DEPLOYMENT.md) and [example specifications](spec/README.md).

## Worker development

The Worker logic lives in the `blasto/` modules, with `blasto/main.blasto` as the entry point. The `.mjs` files only perform I/O. The root `.blasto` files still build the site and the independent UTC greeting. The repository includes the compiled Worker and greeting so you can check the Worker or run Wrangler without a compiler.

```sh
node scripts/build-blasto.mjs --check
node test-i18n.mjs
npx --yes wrangler@4.176.0 deploy --dry-run --config wrangler.jsonc
npx --yes wrangler@4.176.0 dev --local
```

Try `/api/greeting` on the local server. Build the site below for HTML and browser demos.

To change Worker policy, use Blasto 0.8.0 with the Rust WASI target installed. The script uses `BLASTO_BIN` when set, otherwise `blasto` on PATH.

```sh
rustup target add wasm32-wasip1
node scripts/build-blasto.mjs --test-only
node scripts/build-blasto.mjs
node scripts/build-blasto.mjs --check
```

The test command runs `blasto test blasto/main.blasto` both natively and with `--target wasm32-wasip1`. The build uses `--target wasm32-wasip1 --release`. Commit the source together with `generated/blasto/program.wasm` and `generated/blasto/SHA256SUMS`. CI checks the recorded hashes and exercises the committed binary. The separate page and demo build uses the published 0.8.0 CLI with the 0.6.0 examples. Rust 1.88.0 is still required for those builds.

## Local build

Use Node 24, Git and Rust 1.88.0 with rustup. Run these commands from the site root. The public checkout supplies the example programs and WASI test harness. Follow [local setup](docs/SETUP.md#local-build--verification) for the pinned site compiler and browser checks.

```sh
# After installing the compiler and examples
export RUSTUP_TOOLCHAIN=1.88.0
node build-edge.mjs
node test-edge.mjs
node build-demos.mjs
node test-demos.mjs
node build-site.mjs
node test-site.mjs
node test-pages.mjs
node test-ui-browser.mjs
node test-cart-browser.mjs
npx --yes wrangler@4.176.0 deploy --dry-run --config wrangler.jsonc
```

To reuse a checkout, set `BLASTO_TOOLCHAIN` to its path and optionally set `BLASTO_BIN` to the release executable. Relative overrides resolve from this repository. A binary alone cannot supply the example programs.

Preview with `npx --yes wrangler@4.176.0 dev --local`. Check the four-length video player on the homepage and `/videos/`, the seat selector and live programs on `/blasto/`, the Vibe task selector and the greeting on `/cloudflare/`. For the cart, change quantity to zero and confirm the displayed total changes to zero.

Pushes and pull requests run the same checks in GitHub Actions. Keep authored assets in `public/` and commit the Blasto sources for generated pages.

## Free products

Every Blasto product is free, so the site has no signup, billing or waitlist. The old API paths answer 410 and the old pages lead to `/download/`. See [the contract](spec/closed-api.blastospec). The site sets no analytics or tracking cookies and the Worker stores nothing about visitors.

## Where Blasto runs

People install Blasto with the installer app, with Docker or in their own
Cloudflare account. See the [customer install guide](docs/INSTALL.md),
[deployment options](DEPLOYMENT.md#product-deployment-options), the
[deployment contract](spec/deployment.blastospec) and the
[download contract](spec/downloads.blastospec). See [LICENSE](LICENSE) for the
terms of this website.
