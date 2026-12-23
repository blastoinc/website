# Deploying blasto.dev

The manual **Publish blasto.dev** workflow runs the same build and Wrangler 4.176.0 dry run as CI. Leave **deploy** unchecked to validate without Cloudflare credentials.

## Production

1. Configure the repository secret `CLOUDFLARE_API_TOKEN` for the active blasto.dev zone. The deploy script needs zone and DNS read access, Worker script deployment and access to inspect routes and manage the custom domain. It discovers the account ID from the zone.
2. Select the reviewed `main` revision in Actions and enable **deploy**. Only the publish step receives the token. The workflow skips publication on other branches.
3. Confirm that `verify-live.mjs` passes. It compares deployed bytes with the build, checks the 404 and security headers and verifies the greeting against UTC. For a new domain, allow time for DNS and TLS.

The Worker is `blasto-dev`. The custom domain is the apex only. Worker previews and workers.dev are disabled. The script checks for conflicting routes, DNS records and domain bindings before uploading. Wrangler uploads the assets and Worker without changing routes. The Cloudflare API then binds the domain if necessary.

If the initial upload succeeds but binding fails, inspect the existing Worker and DNS ownership before retrying. For a regression, revert the site change on main and run the workflow again. Record the public compiler revision from the checkout log when comparing builds because the toolchain tracks main.

Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries. See [invite configuration](docs/SETUP.md#invite-only-signup).
