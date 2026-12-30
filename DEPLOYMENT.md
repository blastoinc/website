# Deploying blasto.dev

The manual **Deploy to production** workflow runs the same build and Wrangler 4.176.0 dry run as CI. Uncheck **deploy** to validate without Cloudflare credentials.

## Production

1. Configure the repository secret `CLOUDFLARE_API_TOKEN` for the active blasto.dev zone. The deploy script needs zone and DNS read access, Worker script deployment and access to inspect routes and manage the custom domain. It discovers the account ID from the zone.
2. Check that every app in `released` in [downloads.blastospec](spec/downloads.blastospec) has a public repository and a latest GitHub Release with the listed files. Otherwise its links on `/download/` fail.
3. Select the reviewed `main` revision in Actions and keep **deploy** checked. Only the publish step receives the token. The workflow refuses to publish other branches.
4. Confirm that `verify-live.mjs` passes. It compares deployed bytes with the build, checks the 404 and security headers, verifies the greeting against UTC, checks the closed APIs and former signup pages, and follows the GitHub address of every released file. For a new domain, allow time for DNS and TLS.

The Worker is `blasto-dev`. The custom domain is the apex only. Worker previews and workers.dev are disabled. The script checks for conflicting routes, DNS records and domain bindings before uploading. Wrangler uploads the assets and Worker without changing routes. The Cloudflare API then binds the domain if necessary.

If the initial upload succeeds but binding fails, inspect the existing Worker and DNS ownership before retrying. For a regression, revert the site change on main and run the workflow again. When comparing builds, check the site compiler and examples pinned in `.github/actions/build/action.yml` and the Worker checksums in `generated/blasto/SHA256SUMS`.

## Before the first deploy without billing

This version removes signup, billing and the waitlist. The deploy does not touch
Stripe, Twilio, Turnstile, databases or the secrets saved on the Worker. Do these
steps by hand:

1. **Before deploying, cancel every live subscription in Stripe and disable the
   webhook endpoint for blasto.dev.** Afterwards `/api/webhooks/stripe` answers
   410 and nothing processes Stripe events, but Stripe would keep charging.
2. After deploying, delete the old Worker secrets, such as the Stripe, Twilio,
   Turnstile, invite and license values. The Worker ignores them.
3. Decide what to do with the stored billing records, the Turnstile widget and the
   Twilio service. Nothing here deletes them.
4. In the Cloudflare dashboard, keep Web Analytics and log exports off for the
   zone, because `/pricing/#privacy` promises no tracking.

## Product deployment options

The workflow above publishes the marketing site only. Every Blasto product is
free. People choose one of three ways to install it. See the
[customer install guide](docs/INSTALL.md) and `/download/`.

| Way | What the customer does | Where the details are |
| --- | --- | --- |
| Installer app | Opens the app, chooses this computer, a server or Cloudflare, and follows the steps | `blastoinc/stack-installer` |
| Docker | Runs `ghcr.io/blastoinc/<core, vibe, bots, pulse or command-center>` on a computer or server | `docs/self-hosting.md` in each repository |
| Cloudflare | Puts the apps in their own Cloudflare account, with a domain already active there | `blastoinc/stack-installer` |

None of them needs an account at Blasto, a license or a key from Blasto. An AI
provider, Cloudflare or a database company may still charge the customer. On
Cloudflare, PlanetScale provides MySQL and Cloudflare bills it monthly until the
customer deletes the database.

Blasto Node runs as a GUI or a CLI on each computer that should do work, and
installs compute and the AI worker.

Keep these details out of the product pages. Before changing the install note or
`/download/`, confirm that the released installer and images do what they say.
Keep worker credentials out of screenshots.
