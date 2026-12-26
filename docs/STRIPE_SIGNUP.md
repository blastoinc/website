# Blasto signup and billing

The Blasto pages at `/signup/` and `/trial/` share a form. The first opens subscription mode and the second opens a no-card trial. Both accept `?plan=` with free, pulse, vibe, bots, builder, operations or complete. The external module uses same-origin fetch and prevents native form submission. Hosted Checkout handles payment details. The browser stores the language locally and keeps the latest trial receipt or checkout retry details in session storage. English and Spanish use en-US and es-ES dates in the visitor's time zone.

Blasto Inc uses a v3 Commercial-Freemium Hybrid model: the language and OS stay open source, invite holders can start a permanent Free Vibe workspace, and paid Solo, Team and Enterprise plans remain available internally. Public pages stay invite-only and keep paid pricing unannounced. `/pricing/` continues to say that pricing is coming soon.

## Configuration

Copy [the template](../.dev.vars.example) to an ignored .dev.vars for development. Use Worker secrets for credentials. Keep test and production values separate. Run `node test-signup.mjs` offline with no credentials. GitHub Actions checks the generated pages and packaging.

| Setting | Use |
| --- | --- |
| STRIPE_SECRET_KEY | Server credential for Checkout, subscription reads, customer lookup and portal creation. Prefer a restricted key with the necessary permissions. Annual invoicing also needs customer, product, subscription and invoice writes. Blank enables mock Checkout, invoice and portal responses. |
| STRIPE_PUBLISHABLE_KEY | Reserved for client integrations. Hosted Checkout needs no client key here. |
| STRIPE_WEBHOOK_SECRET | Signing secret specific to the webhook endpoint and environment. Blank rejects all webhooks. |
| STRIPE_PORTAL_LOGIN_URL | Activate and copy the [Stripe hosted portal login](https://docs.stripe.com/customer-management/activate-no-code-customer-portal). Public callers verify ownership there. |
| BLASTO_INVOICE_API_KEY | Dedicated bearer secret for trusted invoice creation. Leave unset for public access checks on every request. |
| BLASTO_PORTAL_API_KEY | Separate bearer credential for trusted servers that already verified customer ownership. Never expose it to a browser. |
| BLASTO_ADMIN_URL, BLASTO_ADMIN_API_KEY | HTTPS origin of Blasto Admin and its server bearer token. The catalog only requires the URL. Both are required to issue licenses. |
| BLASTO_DATABASE | `hyperdrive` (recommended) or `d1`. Set it with `node setup.mjs`. See [Database](SETUP.md#database). Unset uses BILLING_KV if bound. |
| BLASTO_SITE_URL | Canonical origin for returns, normally https://blasto.dev. Blank uses the request origin. |
| BLASTO_TRIAL_CARD_UPFRONT | Set false to disable optional Stripe trials. The trial page always starts without a card. |
| BLASTO_WEB_URL | HTTPS web launch URL. Defaults to `/pulse/`. |
| BLASTO_VIBE_MOBILE_URL | HTTPS download URL for Blasto Vibe. Falls back to `BLASTO_VIBE_APP_URL`, then `/vibe/`. |
| BLASTO_BOTS_MOBILE_URL | HTTPS download URL for Blasto Bots. Falls back to `BLASTO_BOTS_APP_URL`, then `/bots/`. |
| STRIPE_PRICE_&lt;ID&gt;_&lt;INTERVAL&gt; | Optional existing recurring price, for example STRIPE_PRICE_BUILDER_ANNUAL. Keep each price aligned with the USD catalog. |
| BLASTO_PROMOS | JSON array of public recurring discounts, e.g. [{"code":"DEMO","discount_pct":10}]. Empty by default. |
| TURNSTILE_SITE_KEY | Public Turnstile site key. The Worker injects it into signup, trial, portal and cancel widgets. |
| TURNSTILE_SECRET_KEY | Worker secret used for siteverify. Missing keys fail closed with 503. |
| TURNSTILE_HOSTNAMES | Optional extra hostnames accepted from siteverify, comma-separated. |

## HTTP contract

All responses include api_version 2026-12-01, no-store and nosniff. Send JSON for signup and portal requests. Errors include `error.code`. Invalid inputs return 400, rate limits 429 and provider failures 502. The browser never receives an Admin license key. Public trial, Checkout, invoice and portal posts also require `cf-turnstile-response`. Missing tokens return 400, failed checks 403 and missing Turnstile keys 503. Rate limits still apply first.

- GET `/api/billing/plans` reads the top-level fields (or legacy `data` envelope) at Blasto Admin's `/api/billing/catalog` with a 2.5 second timeout, then falls back to the built-in v3 catalog (`pricing_version` 3, including Free). Admin catalogs older than version 3 are ignored so the website stays aligned with the v3 book. The public response names plans, Free limits and trial policy. Paid dollar amounts stay unpublished while invite-only access remains. Add `?promo=CODE` for a percentage preview. Deals support code, discount_pct or percent_off, active and expires_at. Only configure public, unrestricted recurring offers. All returned codes are visible.
- POST `/api/signup/trial` accepts email, name, company, selection, optional locale (en or es), promo_code, integer trial_days from 1 to 60 and `cf-turnstile-response`. The default is 14. A 201 response contains trial dates, tenant and license IDs and onboarding links. Selection `free` provisions a permanent Free license instead of a trial. A duplicate returns 409 trial_already_started. Sandbox identifiers are deterministic. A promo on a no-card trial records the code only.
- POST `/api/signup/checkout` uses the same account fields plus interval (monthly or annual), optional boolean include_trial, optional success_url and cancel_url on the site origin or https://blasto.dev, and `cf-turnstile-response`. Free is not a Checkout selection. The Worker computes cents from the v3 catalog, creates a [Checkout Session](https://docs.stripe.com/api/checkout/sessions/create) and returns checkout_url. Annual Solo pricing uses the catalog annual amount. Core adds zero. Applied catalog promos use inline recurring prices, bypass price overrides and disable further promotion entry. Otherwise Stripe accepts its own codes. A mock return creates no subscription. Signup and trial pages do not display paid dollar amounts while pricing remains unannounced.
- GET `/api/signup/status?session_id=…` retrieves the completed session and expanded subscription for `/signup/success/`. Treat session IDs as sensitive. A redirect alone grants no access. The cancel page at `/signup/cancel/` can retry in the same tab or switch to a free trial.
- POST `/api/billing/portal` accepts customer_id or email and an optional return_url. Public requests also send `cf-turnstile-response` and receive the hosted login or 401 if unavailable. Trusted servers may send Authorization Bearer with BLASTO_PORTAL_API_KEY to create a portal session directly. An email must resolve to exactly one customer.

## Annual contracts

POST `/api/signup/invoice` with JSON. Public callers send `cf-turnstile-response` with action `invoice` or `signup` and an invite. The Worker validates and redeems the invite before creating Stripe resources. Trusted servers can send `Authorization: Bearer <BLASTO_INVOICE_API_KEY>` without Turnstile or an invite. A supplied code still goes through the invite checks. The portal credential grants no invoice access. Both paths enforce the signup limits.

```json
{
  "billing_cycle": "annual",
  "plan": "builder",
  "products": ["pulse", "vibe"],
  "seats": 12,
  "workers": 2,
  "email": "billing@example.org",
  "name": "Ana Ruiz",
  "company": "Example",
  "billing_contact": "Accounts Payable",
  "po_number": "PO-203",
  "net_terms": "net_45"
}
```

Use a catalog plan ID or its Checkout alias `selection`. Supply the exact included products or omit the array. Seats (positive integer, default 1) and workers (nonnegative integer, default 0) are contract metadata. Optional `tier` is `solo`, `team` or `enterprise`. Without a tier, one seat is Solo and two or more seats are Team. Enterprise must be requested explicitly. Solo requires 1 seat, Team requires 2 to 100 seats, and Enterprise requires 25 or more seats. A seat count that does not match the requested or inferred tier is rejected. The annual catalog price is per plan. Checkout promo rules apply. Email receives the invoice. Billing contact and PO number are optional text fields. Choose `net_15`, `net_30`, `net_45` or `net_60`, or send numeric `days_until_due` of 15, 30, 45 or 60. The two fields must agree. The default is Net 30.

The Worker creates a customer and a [yearly subscription](https://docs.stripe.com/api/subscriptions/create) with `collection_method=send_invoice`. It [finalizes drafts](https://docs.stripe.com/api/invoices/finalize) and [sends open invoices](https://docs.stripe.com/api/invoices/send). Configure eligible card, ACH and bank transfer methods for the Hosted Invoice Page in Stripe. Verify them in a sandbox before launch. Check Stripe for an existing contract after a timeout before resubmitting.

HTTP 200 includes `mode`, `invoice_id`, `subscription_id`, `hosted_invoice_url`, `invoice_number`, `status`, `due_at` (UTC), `days_until_due`, `net_terms`, `amount_cents`, `currency` and `po_number`. Keep the hosted URL private. Mock mode uses the same gates and prices, stable identifiers and the current UTC date plus the agreed days. It sends no invoice.

## Invite checks

Trial and Checkout require `invite_code` or `inviteCode`. The Worker redeems before trial provisioning and validates before Checkout, including mock sessions. Signed Checkout fulfillment requires successful redemption before provisioning and records it by subscription for retries.

See [setup](SETUP.md#invite-only-signup) for secrets and offline codes. POST `/api/v1/invites/validate` sends only the code. POST `/api/v1/invites/redeem` sends code, normalized email and product `website` with the server-only `X-Blasto-Service-Secret` header. Neither request follows redirects. Missing codes return 400, invalid codes 404, expired, revoked or exhausted codes 410, throttling 429 and unavailable checks 503.

Only the Checkout session carries the code. Subscriptions marked `invite_required` wait for Checkout fulfillment. Older subscriptions retain first-event provisioning. Status polling only reads the license link. Unlinked Checkout sessions require a code. Redemption failures log the subscription ID and error code and return a non-2xx response so Stripe can retry. The [selected database](SETUP.md#database), or BILLING_KV, stores redemption markers for seven days so provisioning retries can reuse a successful redemption across restarts.

## Fulfillment and operations

Register https://blasto.dev/api/webhooks/stripe in [Stripe Webhooks](https://docs.stripe.com/webhooks). Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.finalized, invoice.sent, invoice.paid, invoice.payment_succeeded, invoice.payment_failed, invoice.marked_uncollectible and invoice.voided. Configure the endpoint signing secret. Verify a sandbox checkout and cancellation before enabling live payments. The Worker verifies v1 HMAC-SHA256 on the timestamp, a period and the unmodified request text with Web Crypto and a 300-second tolerance. A successful replay returns duplicate true. Failed work remains retryable.

Checkout and subscription metadata carry the selection, workspace, seats and tier. The first eligible creation event calls POST `/api/admin/licenses` with plan `solo` for a one-seat paid Checkout, or `team` / `enterprise` when the invoice metadata says so. Solo licenses request 1 user and 3 workers. Team and Enterprise request 2 workers per paid seat. Account details, duration_days, entitlements.products and send_email true are included. No-card trials use plan `trial` directly. Selection `free` uses plan `free` with 1 user, 1 project and 1 worker. Complete includes pulse, vibe, bots, core and command-center. The Worker links subscription IDs to license IDs. Updates activate or suspend access, deletion revokes it and failed invoices suspend it via POST `/api/admin/licenses/{id}/status`. Without Admin credentials, events report the intended action only.

Annual invoice subscriptions wait for payment even when Stripe calls a new subscription active. A signed payment provisions from the subscription metadata snapshot with the absolute service end or updates the linked license in place. A failure, uncollectible invoice or uncovered void sets `suspended_unpaid`. The store tracks the failure time and outstanding invoice IDs and periods separately from paid coverage. A delayed success cannot clear a newer suspension. A void covered by an equal or later payment leaves access unchanged.

With both Admin settings and a known tenant, the Worker posts invoice details to `/api/admin/invoices/sync-stripe` using the Admin bearer token. Finalization and sending report `open`, successful payment reports `paid`, and failure, write-off and void report `past_due`, `uncollectible` and `void`. Tenant links come from Admin or signed metadata. An unknown tenant skips reporting until a later event supplies the link. A failed sync leaves the event retryable.

Initial Checkout licenses use 31 or 366 days. For linked subscriptions, paid invoices send `status: active` to the same status endpoint. The Worker uses the latest subscription line period end, falling back to the invoice period end. It ignores missing or elapsed periods. The Worker includes an absolute `expires_at` only when the period extends coverage and records it after Admin accepts the update. Equal or earlier periods still restore active status without changing the recorded expiration. Deletion or cancellation permanently blocks subsequent renewals for that subscription ID, including delayed invoices with future period ends. An invoice that arrives before its subscription link is available can be retried. The public policy includes seven offline days, period-end cancellation and a 14-day new annual refund window. Configure cancellation and refunds separately in billing operations.

Rate limits (20 per IP and 8 per signup email per endpoint in ten minutes), duplicate trial records and event and subscription caches are bounded to 5,000 entries per store per isolate. Restarts and other isolates can bypass them. The [selected database](SETUP.md#database) persists subscription links, paid renewal expirations, permanent subscription revocation markers and seven days of event IDs across restarts. Without one, a Worker KV binding named BILLING_KV does the same but is eventually consistent. No backend claims an event atomically, so two isolates can process simultaneous deliveries. Before production enforce uniqueness in Blasto Admin, reconcile missed events and configure edge rate limits. Avoid mixing live Stripe with sandbox provisioning.
