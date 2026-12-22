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
node build-demos.mjs
node test-demos.mjs
node build-site.mjs
node test-site.mjs
node test-pages.mjs
npx --yes wrangler@4.176.0 deploy --dry-run --config wrangler.jsonc
```

To reuse a checkout, set `BLASTO_TOOLCHAIN` to its path and optionally set `BLASTO_BIN` to the release executable. Relative overrides resolve from this repository. A binary alone cannot supply the example programs.

Preview with `npx --yes wrangler@4.176.0 dev --local`. Check the video on the homepage, the seat selector and live programs on `/blasto/`, the Vibe task selector and the greeting on `/cloudflare/`. For the cart, change quantity to zero and confirm the displayed total changes to zero.

Pushes and pull requests run the same checks in GitHub Actions. Keep authored assets in `public/` and commit the Blasto sources for generated pages.

## Self-service billing

Start a no-card trial at `/trial/` or subscribe at `/signup/`. Checkout returns to `/signup/success/` or `/signup/cancel/`. See [Stripe signup](docs/STRIPE_SIGNUP.md) for the billing, signup and webhook APIs, preview modes and production configuration.

## Where Blasto runs

Compare Cloudflare Workers at the global edge, self-hosted Docker or Node.js
on a VPS, AWS or Kubernetes without Cloudflare, and one-click local install
with an optional worker. See [deployment options](DEPLOYMENT.md#product-deployment-options)
and the [BlastoSpec v5 contract](spec/deployment.json). All three product
paths require strict Ed25519 license verification. This private website is
covered by the [commercial license](LICENSE).
