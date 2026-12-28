# Deploying blasto.dev

The manual **Deploy to production** workflow runs the same build and Wrangler 4.176.0 dry run as CI. Uncheck **deploy** to validate without Cloudflare credentials.

## Production

1. Configure the repository secret `CLOUDFLARE_API_TOKEN` for the active blasto.dev zone. The deploy script needs zone and DNS read access, Worker script deployment and access to inspect routes and manage the custom domain. It discovers the account ID from the zone.
2. Choose a database with `node setup.mjs`, apply its schema and commit `wrangler.jsonc`. Hyperdrive with MySQL is recommended and D1 is supported. See [Database](docs/SETUP.md#database). Existing installs can skip this step. Set `TURNSTILE_SITE_KEY` and the `TURNSTILE_SECRET_KEY` Worker secret before publishing. See [Turnstile bot protection](docs/SETUP.md#turnstile-bot-protection).
3. Select the reviewed `main` revision in Actions and keep **deploy** checked. Only the publish step receives the token. The workflow refuses to publish other branches.
4. Confirm that `verify-live.mjs` passes. It compares deployed bytes with the build, checks the 404 and security headers and verifies the greeting against UTC. For a new domain, allow time for DNS and TLS.

The Worker is `blasto-dev`. The custom domain is the apex only. Worker previews and workers.dev are disabled. The script checks for conflicting routes, DNS records and domain bindings before uploading. Wrangler uploads the assets and Worker without changing routes. The Cloudflare API then binds the domain if necessary.

If the initial upload succeeds but binding fails, inspect the existing Worker and DNS ownership before retrying. For a regression, revert the site change on main and run the workflow again. When comparing builds, check the site compiler and examples pinned in `.github/actions/build/action.yml` and the Worker checksums in `generated/blasto/SHA256SUMS`.

## Product deployment options

The workflow above publishes the marketing site only. For the Blasto Cloud
pilot, update Admin first so it can recognize a retry of the same invitation.
Then configure the [separate signup and payment switches](docs/STRIPE_SIGNUP.md#blasto-cloud).
Only Admin and the private operator can provision workspaces. Both the desktop
and CLI versions of `blastoinc/stack-installer` open Cloud signup in the browser.
The two customer-run paths continue below. See the
[customer install guide](docs/INSTALL.md).

| Part | Customer | Installer |
| --- | --- | --- |
| Account | Signs in through the browser | Handles licenses and keys |
| Location | Chooses Cloudflare, with a domain already active there, or on-premise, with Docker Desktop installed first | Sets up every product there |
| Database | Keeps Hyperdrive with MySQL (recommended), or chooses D1 or their own MySQL server | Creates and connects it, or connects to the customer's server |
| Compute | Runs Blasto Node as a GUI or a CLI on each computer | Blasto Node installs compute and the AI worker |

The public site shows only a short install note and never hosts the installer
GUI. Keep the details below out of public pages. Before changing the note,
confirm that a released installer does what it says.

Hyperdrive runs only on Cloudflare. On-premise, the same choice means the
products connect to MySQL directly, and D1 covers Core only while the other apps
use MySQL on the server. On Cloudflare, PlanetScale provides MySQL and Cloudflare
bills it monthly until the customer deletes the database.

Command Center installs, but customers cannot sign in to it yet.

### Runtime checks for operators

These checks cover the runtimes underneath the installer. They are not customer
instructions. Use the installed version's Help & Docs for commands.

| Path | Setup | Acceptance check |
| --- | --- | --- |
| Cloudflare Workers | Deploy to Cloudflare's global edge with the product's configured bindings. | Confirm a request reaches the intended Worker. Keep `upload_source_maps` false for blasto.dev and exclude maps from public assets. |
| Self-hosted | Run Node.js or pull private Docker Hub images for Docker on a VPS, AWS or Kubernetes. Configure the database, S3, MinIO or local disk, SMTP and automatic Let's Encrypt HTTPS. Existing SQLite and Postgres installs remain supported. | Without Cloudflare credentials or services, verify HTTPS, mail delivery and persistence of records and files after restart. |
| One-click local install | Use http://localhost without SSL or bundled Caddy for https://*.localhost with one-command local CA trust. | Confirm the local Blasto worker registers automatically. Repeat on a fresh install with `--no-worker` and confirm no registration. |

Keep worker credentials out of screenshots.

All three product paths require strict Ed25519 license verification before
granting commercial access. Verify the signed entitlement with a trusted
public key and enforce scope and validity. Reject missing, malformed,
altered, expired or out-of-scope licenses. Keep signing keys off the site
and out of distributed packages. The worker opt-out only skips registration.

Both signup endpoints require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries. See [invite configuration](docs/SETUP.md#invite-only-signup).
