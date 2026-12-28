import { decide, facts, headers, invoke, route, services, shapes } from "./blasto/blasto-runtime.mjs";
import { billingStore } from "./database.mjs";
import en from "./i18n/locales/en.json" with { type: "json" };
import es from "./i18n/locales/es.json" with { type: "json" };
import { turnstileToken, verifyTurnstile } from "./turnstile.mjs";

// This file performs the I/O for billing: fetch, WebCrypto, storage and per-isolate maps.
// Requests, validation, limits, state changes, error codes and replies come from
// blasto/catalog.blasto, signup.blasto, invites.blasto, invoice.blasto, webhook.blasto, stripe.blasto,
// identity.blasto and replies.blasto.
const trials = new Map(), limits = new Map(), events = new Set(), licenses = new Map();
const tenants = new Map(), failureTimes = new Map();
const phoneLimits = new Map();
const syncing = new Set(), redeemed = new Set(), revocations = new Set(), renewals = new Map(), suspensions = new Map();
const encoder = new TextEncoder();

function respond({ status, body }, extra) {
  return Response.json(body, { status, headers: { ...headers, ...extra } });
}
// Without a code, Blasto reports a failed request to another service.
function failure(code = "", extra) {
  return respond(JSON.parse(invoke("billingFailure", code)), extra);
}
// Ask Blasto for a decision. An error code in the answer ends the request.
function ask(op, input) {
  const answer = decide(op, input);
  if (answer.error) throw failure(answer.error, answer.headers);
  return answer;
}
// Keep the memory of a long-lived isolate bounded.
function bound(store) {
  while (store.size > 5000) store.delete(store.keys().next().value);
}
function limit(scope, key) {
  const { until, count } = limits.get(key) ?? { until: 0, count: 0 };
  const entry = decide("attempt", { scope, now: Date.now(), until, count });
  limits.set(key, entry);
  bound(limits);
  if (entry.error) throw failure(entry.error);
}
function hourLimit(scope, key, locale) {
  const { until, count } = phoneLimits.get(key) ?? { until: 0, count: 0 };
  const entry = decide("hourAttempt", { scope, now: Date.now(), until, count });
  phoneLimits.set(key, entry);
  bound(phoneLimits);
  if (entry.error) throw phoneFailure(entry.error, locale);
}
async function hmacHex(pepper, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(signature), n => n.toString(16).padStart(2, "0")).join("");
}
function pepper(env) {
  return env.IDENTITY_PEPPER?.trim() || "";
}
function phoneFailure(code, locale) {
  const answer = decide("phoneFailure", { code: code || "", locale });
  const catalog = answer.body.locale === "es" ? es : en;
  return Response.json({ ...answer.body, error: { ...answer.body.error, message: catalog[answer.key] } },
    { status: answer.status, headers });
}
async function twilio(env, call) {
  const sid = env.TWILIO_ACCOUNT_SID?.trim() || "";
  const token = env.TWILIO_AUTH_TOKEN?.trim() || "";
  try {
    const headers = { Authorization: "Basic " + btoa(sid + ":" + token) };
    if (call.form) headers["Content-Type"] = "application/x-www-form-urlencoded";
    const response = await fetch(call.url, {
      method: call.method, headers, body: call.form ? new URLSearchParams(call.form) : undefined,
      redirect: "error", signal: AbortSignal.timeout(8000),
    });
    const payload = await response.json().catch(() => ({}));
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      return { ...payload, http_status: response.status };
    }
    return { http_status: response.status };
  } catch {
    return null;
  }
}
async function upstream(url, options = {}, timeout = 8000) {
  const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error("Upstream status " + response.status);
  return response.json();
}
// Admin HTTP spreads fields at the root. Older adapters wrap them in data.
function adminPayload(response) {
  return { ...response?.data, ...response };
}
async function adminPost(env, url, body) {
  const response = await upstream(url, {
    method: "POST", body: JSON.stringify(body),
    headers: { Authorization: "Bearer " + env.BLASTO_ADMIN_API_KEY, "Content-Type": "application/json" },
  });
  return facts(adminPayload(response), shapes.license);
}
function admin(env, segments, body) {
  return adminPost(env, [services(env).licenses, ...segments.map(encodeURIComponent)].join("/"), body);
}
function address(base, query) {
  const url = new URL(base);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return url.href;
}
function stripe(env, { url, version, query, form }, key) {
  const headers = { Authorization: "Bearer " + env.STRIPE_SECRET_KEY, "Stripe-Version": version };
  if (key) headers["Idempotency-Key"] = key;
  return upstream(address(url, query), form ? { method: "POST", headers, body: new URLSearchParams(form) } : { headers });
}
// Collect what the price rules need: the Admin catalog when it answers, and settings.
async function source(env) {
  const { catalog: url } = services(env);
  let catalog;
  if (url) {
    try {
      catalog = adminPayload(await upstream(url, {}, 2500));
    } catch { /* The public catalog can be unavailable independently of provisioning. */ }
  }
  return { admin: Boolean(catalog), catalog: facts(catalog, shapes.catalog),
    promos: facts(JSON.parse(env.BLASTO_PROMOS || "[]"), shapes.promos),
    card_upfront: String(env.BLASTO_TRIAL_CARD_UPFRONT), stripe: Boolean(env.STRIPE_SECRET_KEY), now: Date.now() };
}
// Parse an address for the redirect rules. Only the start of the input matters to them.
function link(value, base) {
  const parts = { given: value !== undefined, parsed: false, value: "", origin: "", credentials: false, href: "" };
  if (typeof value !== "string") return parts;
  try {
    const url = new URL(value, base);
    return { ...parts, parsed: true, value: value.slice(0, 8).toWellFormed(), origin: url.origin,
      credentials: Boolean(url.username || url.password), href: url.href };
  } catch { return parts; }
}
function onboarding(env) {
  return { web: env.BLASTO_WEB_URL || "",
    vibe_mobile: env.BLASTO_VIBE_MOBILE_URL || "", vibe_app: env.BLASTO_VIBE_APP_URL || "",
    bots_mobile: env.BLASTO_BOTS_MOBILE_URL || "", bots_app: env.BLASTO_BOTS_APP_URL || "" };
}

let warnedOffline = false;
async function checkInvite(env, code, email = "", owner = "", workspace = "") {
  const offline = env.BLASTO_INVITE_CODES || "";
  if (offline.trim() && !warnedOffline) {
    console.warn("BLASTO_INVITE_CODES offline/CI override active. Admin invite checks are disabled.");
    warnedOffline = true;
  }
  const secret = env.BLASTO_INVITE_SERVICE_SECRET?.trim();
  const step = ask("invite", { offline, secret: Boolean(secret), code, email, owner, workspace });
  if (step.mode === "offline") return;

  const headers = { "Content-Type": "application/json" };
  if (step.private) headers["X-Blasto-Service-Secret"] = secret;
  if (step.owner) headers["X-Blasto-Cloud-Owner"] = step.owner;
  let response, result;
  try {
    const base = step.owner ? services(env).cloud : services(env).invites;
    response = await fetch(new URL(step.path, base).href, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000), headers, body: JSON.stringify(step.body),
    });
    result = await response.json();
  } catch { /* Blasto treats a missing result as an unavailable service. */ }
  ask("inviteAnswer", { accepted: Boolean(response?.ok), status: response?.status ?? 0,
    result: facts(result, shapes.invite), retry: response?.headers.get("Retry-After") ?? "" });
}

async function digestHex(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
}

function cloudEnabled(env) {
  return decide("managedEnabled", { enabled: env.BLASTO_CLOUD_ENABLED || "", url: services(env).cloud,
    configured: Boolean(env.BLASTO_CLOUD_SERVICE_SECRET?.trim() && pepper(env)) });
}

async function cloudPost(env, method, body) {
  const url = services(env).cloud, secret = env.BLASTO_CLOUD_SERVICE_SECRET;
  ask("cloudService", { url, configured: Boolean(secret?.trim()) });
  let response, result;
  try {
    response = await fetch(url + method, {
      method: "POST", body: JSON.stringify(body), redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { "X-Blasto-Service-Secret": secret, "Content-Type": "application/json" },
    });
    result = adminPayload(await response.json());
  } catch { /* A missing reply is handled by CloudAnswer. */ }
  const fields = facts(result, shapes.cloud);
  ask("cloudAnswer", { status: response?.status ?? 0, result: fields });
  return fields;
}

async function cloudQuote(env, params) {
  const order = ask("cloudPreview", { available: cloudEnabled(env), query: facts(Object.fromEntries(params), shapes.query) });
  const result = await cloudPost(env, "quote", order);
  return respond(ask("cloudEstimate", { ...order, result }));
}

async function cloudStatus(env, id, receipt, paid = false) {
  ask("identityReady", { pepper: Boolean(pepper(env)) });
  const proof = await hmacHex(pepper(env), "cloud-status:" + id);
  const request = ask("cloudStatusRequest", { id, valid: paid || receipt === proof });
  const result = await cloudPost(env, "status", request);
  return respond(ask("cloudProgress", { result, expected: id, proof, created: false }));
}

async function managedOrder(env, quote, body, action) {
  const { account } = quote;
  const identity = ask("trialIdentity", { value: account.email, size: account.email.length });
  const owner = await hmacHex(pepper(env), identity.email);
  const base_product = env.STRIPE_CLOUD_BASE_PRODUCT || "", user_product = env.STRIPE_CLOUD_USER_PRODUCT || "";
  const invoice = action === "invoice" ? ask("invoiceStart", { quote, body }) : null;
  const billing = Boolean(env.STRIPE_WEBHOOK_SECRET && (!invoice || (base_product && user_product)));
  const order = ask("cloudReservation", { quote, body, owner, days: invoice?.contract.days ?? 0, billing });
  if (account.code) await checkInvite(env, account.code, "", owner);
  const result = await cloudPost(env, "reserve", order);
  return ask("cloudAttach", { quote, body, owner, result, base_product, user_product });
}

async function managedTrial(env, quote) {
  if (quote.redeem) await checkInvite(env, quote.account.code, quote.redeem, quote.cloud.owner, quote.cloud.id);
  const confirmation = ask("cloudConfirmation", { quote });
  const result = await cloudPost(env, "confirm", confirmation);
  const proof = await hmacHex(pepper(env), "cloud-status:" + confirmation.id);
  return respond(ask("cloudProgress", { result, expected: confirmation.id, proof, created: true }));
}

async function trial(env, quote) {
  const { days, account } = quote;
  ask("identityReady", { pepper: Boolean(pepper(env)) });
  const identity = ask("trialIdentity", { value: account.email, size: account.email.length });
  const key = decide("reservationKey", { hash: await hmacHex(pepper(env), identity.email), plan: quote.plan.id });
  const now = Date.now();
  trials.set(key, ask("reserve", { now, until: trials.get(key) ?? 0, days }).until);
  bound(trials);
  try {
    await checkInvite(env, account.code, quote.redeem);
    const hash = await digestHex(key);
    const { live } = services(env);
    const license = live ? await admin(env, [], decide("trialLicense", { quote })) : facts(null, []);
    return respond(ask("trialReply", { quote, live, now, hash, license, onboarding: onboarding(env) }));
  } catch (error) {
    trials.delete(key);
    throw error;
  }
}
async function phoneSignup(request, env, action) {
  const url = new URL(request.url);
  const ip = request.headers.get("CF-Connecting-IP") || "";
  const input = await request.json().catch(() => null);
  const locale = decide("phoneLocale", {
    asked: typeof input?.locale === "string" ? input.locale : "",
    query: url.searchParams.get("lang") ?? "",
    cookie: request.headers.get("cookie") ?? "",
    accept: request.headers.get("accept-language") ?? "",
  });
  try {
    const access = ask("access", { endpoint: action, path: url.pathname, ip, own: url.origin,
      configured: env.BLASTO_SITE_URL ? new URL(env.BLASTO_SITE_URL).origin : "",
      origin: request.headers.get("Origin") || "", supplied: request.headers.has("Origin"),
      invoiceKey: false, trusted: false });
    if (access.limit_key) limit("ip", access.limit_key);
    const body = facts(input, shapes.body);
    ask("form", { body });
    const challenge = await verifyTurnstile(turnstileToken(input), env, ip, access.actions);
    if (!challenge.ok) throw phoneFailure(challenge.error, locale);
    ask("twilioReady", { sid: Boolean(env.TWILIO_ACCOUNT_SID?.trim()), token: Boolean(env.TWILIO_AUTH_TOKEN?.trim()),
      service: Boolean(env.TWILIO_VERIFY_SERVICE_SID?.trim()) });
    ask("identityReady", { pepper: Boolean(pepper(env)) });
    if (action === "phoneStart") {
      const start = ask("phoneStart", { body });
      hourLimit("ip", "phone-start-ip:" + await hmacHex(pepper(env), ip), locale);
      hourLimit("phone", "phone-start:" + await hmacHex(pepper(env), start.phone), locale);
      const lookup = await twilio(env, decide("lookupCall", { phone: start.phone }));
      ask("lookupType", { result: facts(lookup, shapes.lookup) });
      const started = await twilio(env, decide("verifyStartCall", { service: env.TWILIO_VERIFY_SERVICE_SID.trim(), phone: start.phone }));
      ask("verifyStarted", { result: facts(started, shapes.verify) });
      return respond(decide("phoneStartReply", { locale }));
    }
    const check = ask("phoneCheck", { body });
    const verified = await twilio(env, decide("verifyCheckCall", {
      service: env.TWILIO_VERIFY_SERVICE_SID.trim(), phone: check.phone, code: check.code }));
    ask("verifyChecked", { result: facts(verified, shapes.verify) });
    ask("identityReady", { pepper: Boolean(pepper(env)) });
    const secret = env.BLASTO_INVITE_SERVICE_SECRET?.trim() || "";
    const grantUrl = services(env).grant;
    ask("grantReady", { secret: Boolean(secret), admin: grantUrl || "" });
    const cf = request.cf || {};
    const payload = decide("grantBody", {
      emailHash: await hmacHex(pepper(env), check.canonical.email),
      phoneHash: await hmacHex(pepper(env), check.phone),
      ipHash: await hmacHex(pepper(env), ip),
      asn: cf.asn == null ? "" : String(cf.asn),
      organization: typeof cf.asOrganization === "string" ? cf.asOrganization : "",
      country: typeof cf.country === "string" ? cf.country : "",
      address: check.email, name: check.name, company: check.company, locale,
    });
    let response, result;
    try {
      response = await fetch(grantUrl, {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json", "X-Blasto-Service-Secret": secret },
        body: JSON.stringify(payload),
      });
      result = await response.json().catch(() => null);
    } catch { /* Blasto treats a missing Admin answer as a failed grant. */ }
    ask("grantAnswer", { accepted: Boolean(response?.ok), status: response?.status ?? 0 });
    return respond(decide("phoneCheckReply", { locale }));
  } catch (error) {
    if (error instanceof Response) {
      const data = await error.clone().json().catch(() => null);
      if (data?.error?.code && !data.error.message) return phoneFailure(data.error.code, locale);
      return error;
    }
    return phoneFailure("", locale);
  }
}
async function checkout(env, quote) {
  const { code } = quote.account;
  if (!quote.cloud.id) await checkInvite(env, code);
  const { key, ref } = ask("cloudStripe", { id: quote.cloud.id, step: "checkout", ref: crypto.randomUUID() });
  let session = null;
  if (quote.stripe) session = await stripe(env, decide("sessionForm", { quote, ref, price: env[quote.price_name] || "" }), key);
  if (quote.redeem) await checkInvite(env, code, quote.redeem, quote.cloud.owner, quote.cloud.id);
  return respond(ask("sessionReply", { quote, ref, session: facts(session, shapes.session), onboarding: onboarding(env) }));
}

async function invoice(env, quote, body) {
  const start = ask("invoiceStart", { quote, body });
  if (start.invite && !quote.cloud.id) await checkInvite(env, start.invite);
  if (start.redeem) await checkInvite(env, start.invite, start.redeem, quote.cloud.owner, quote.cloud.id);
  const hash = await digestHex(start.key);
  const price = env[quote.price_name] || "";
  let { contract } = start;
  let step = "", result = facts(null, []);
  for (;;) {
    const next = ask("invoiceStep", { quote, contract, step, result, price, hash, now: Date.now() });
    if (!next.call) return respond(next);
    ({ contract, step } = next);
    const { key } = ask("cloudStripe", { id: quote.cloud.id, step, ref: hash });
    result = facts(await stripe(env, next.call, key), shapes.stripeInvoice);
  }
}

async function portal(trusted, env, input, body, origin) {
  const login = env.STRIPE_PORTAL_LOGIN_URL;
  const { mode, return_url, lookup, ...plan } = ask("portal", { body, origin, back: link(input.return_url, origin),
    live: Boolean(env.STRIPE_SECRET_KEY), trusted, login_set: Boolean(login), login: link(login) });
  let { customer, url } = plan;
  if (lookup) ({ customer } = ask("customer", { matches: facts(await stripe(env, lookup), shapes.customers) }));
  if (mode === "stripe") url = String((await stripe(env, decide("portalForm", { customer, return_url }))).url ?? "");
  else url = address(url, plan.query);
  return respond(ask("portalReply", { mode, url }));
}

async function verify(raw, header, secret) {
  const { prefix, signatures } = ask("signature", { configured: Boolean(secret), header: header ?? "", now: Date.now() });
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const hex of signatures) {
    const signature = Uint8Array.from(hex.match(/../g), byte => parseInt(byte, 16));
    if (await crypto.subtle.verify("HMAC", key, signature, encoder.encode(prefix + raw))) return true;
  }
  return false;
}

async function redeemCheckout(env, { subscription, code, invite_key: key, ttl, buyer }, order) {
  try {
    const store = billingStore(env);
    const done = redeemed.has(key) || Boolean(await store?.get(key));
    if (ask("redemption", { code, done }).done) return;
    await checkInvite(env, code, buyer.email, order?.owner_ref, order?.id);
    redeemed.add(key);
    bound(redeemed);
    await store?.put(key, "1", { expirationTtl: ttl });
  } catch (error) {
    const reason = error instanceof Response ? (await error.clone().json()).error.code : error.message;
    console.error("Stripe invite redemption failed", subscription, reason);
    throw error;
  }
}

async function sync(env, delivery) {
  const { action, license_key: key, revocation_key: marker } = delivery;
  const { key: renewal, suspension_key: suspensionKey, failed_key: failedKey, tenant_key: tenantKey } = delivery.renewal;
  if (!delivery.sync) return action;
  const store = billingStore(env);
  if (delivery.revoke) {
    revocations.add(marker);
    bound(revocations);
    await store?.put(marker, "1");
  }
  const { step, outcome, license, save, redeem, segments, body, suspension, failed } = ask("fulfill", { delivery,
    revoked: revocations.has(marker) || Boolean(await store?.get(marker)),
    failed: failedKey ? String(await store?.get(failedKey) ?? failureTimes.get(failedKey) ?? "") : "",
    suspension: suspensionKey ? String(await store?.get(suspensionKey) ?? suspensions.get(suspensionKey) ?? "") : "",
    cachedExpiry: renewals.get(renewal) ?? "",
    storedExpiry: renewal ? String(await store?.get(renewal) ?? "") : "",
    cached: licenses.get(key) ?? "", stored: String(await store?.get(key) ?? "") });
  if (save) await store?.put(key, license);
  if (step !== "done") {
    if (redeem) await redeemCheckout(env, delivery);
    const result = await admin(env, segments, body);
    const { license: linked, tenant } = ask("linked", { result, step });
    if (linked) {
      licenses.set(key, linked);
      bound(licenses);
      await store?.put(key, linked);
    }
    if (tenant) {
      tenants.set(tenantKey, tenant);
      bound(tenants);
      await store?.put(tenantKey, tenant);
    }
    if (renewal && body.expires_at) {
      const expiry = body.expires_at;
      await store?.put(renewal, expiry);
      renewals.set(renewal, expiry);
      bound(renewals);
    }
  }
  if (failed !== undefined) {
    failureTimes.set(failedKey, failed);
    bound(failureTimes);
    await store?.put(failedKey, failed);
  }
  if (suspension !== undefined) {
    suspensions.set(suspensionKey, suspension);
    bound(suspensions);
    await store?.put(suspensionKey, suspension);
  }
  return outcome;
}
async function managedSync(env, delivery, instruction, store) {
  if (instruction.redeem) await redeemCheckout(env, delivery, instruction.confirm);
  let result;
  if (instruction.confirm) result = await cloudPost(env, "confirm", instruction.confirm);
  if (instruction.billing) result = await cloudPost(env, "billing", instruction.billing);
  if (result) {
    const { license, tenant } = ask("cloudLink", { result });
    const { license_key, renewal: { tenant_key } } = delivery;
    licenses.set(license_key, license);
    tenants.set(tenant_key, tenant);
    bound(licenses);
    bound(tenants);
    await store?.put(license_key, license);
    await store?.put(tenant_key, tenant);
  }
  return instruction.outcome;
}

async function webhook(request, env, seen) {
  const raw = await request.text();
  const signed = await verify(raw, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET);
  let event;
  try { if (signed) event = JSON.parse(raw); } catch { /* Blasto refuses an event without fields. */ }
  const payload = facts(event, shapes.event);
  const delivery = ask("delivery", { signed, now: Date.now(), live: services(env).live, event: payload });
  const { id, lock, event_key: key, ttl } = delivery;
  const store = billingStore(env);
  const persisted = await store?.get(key);
  const { duplicate } = ask("admit", { seen: seen.has(id) || Boolean(persisted), busy: syncing.has(lock) });
  if (duplicate) return respond(decide("receipt", { action: "", duplicate }));
  syncing.add(lock);
  try {
    const managed = ask("cloudEvent", { delivery, event: payload });
    const action = managed.managed ? await managedSync(env, delivery, managed, store) : await sync(env, delivery);
    if (delivery.renewal.report) {
      const { license_key, subscription, renewal: { tenant_key } } = delivery;
      const { body } = ask("invoiceSync", { event: payload, subscription,
        tenant: String(tenants.get(tenant_key) || await store?.get(tenant_key) || ""),
        license: String(licenses.get(license_key) || await store?.get(license_key) || "") });
      if (body) await adminPost(env, services(env).invoices, body);
    }
    await store?.put(key, "1", { expirationTtl: ttl });
    seen.add(id);
    bound(seen);
    return respond(decide("receipt", { action, duplicate }));
  } finally { syncing.delete(lock); }
}

async function status(env, id) {
  const lookup = ask("session", { configured: Boolean(env.STRIPE_SECRET_KEY), id });
  const session = facts(await stripe(env, lookup), shapes.session);
  const { key, cloud } = ask("completed", { session });
  if (cloud) return cloudStatus(env, cloud, "", true);
  const license = String(licenses.get(key) || await billingStore(env)?.get(key) || "");
  return respond(decide("statusReply", { id, session, license, onboarding: onboarding(env) }));
}

async function plans(env, promo) {
  return respond(ask("plans", { source: await source(env), query: facts({ promo: promo ?? undefined, cloud: cloudEnabled(env),
    webhook: Boolean(env.STRIPE_WEBHOOK_SECRET) }, shapes.query) }));
}

export async function handleBillingApi(request, env = {}, seen = events, action = route(request)) {
  try {
    const url = new URL(request.url);
    if (action === "status") return await status(env, url.searchParams.get("session_id") || "");
    if (action === "plans") return await plans(env, url.searchParams.get("promo"));
    if (action === "stripe") return await webhook(request, env, seen);
    if (action === "phoneStart" || action === "phoneCheck") return await phoneSignup(request, env, action);
    const path = url.pathname;
    const ip = request.headers.get("CF-Connecting-IP");
    if (action === "cloudQuote" || action === "cloudStatus") {
      if (ip) limit("ip", path + ":" + ip);
      if (action === "cloudQuote") return await cloudQuote(env, url.searchParams);
      const info = await request.json().catch(() => null);
      return await cloudStatus(env, info?.id ?? "", info?.receipt);
    }
    // Compare server credentials here. Secrets never cross into Blasto.
    const access = ask("access", { endpoint: action, path, ip: ip ?? "", own: url.origin,
      configured: env.BLASTO_SITE_URL ? new URL(env.BLASTO_SITE_URL).origin : "",
      origin: request.headers.get("Origin") || "", supplied: request.headers.has("Origin"),
      invoiceKey: Boolean(env.BLASTO_INVOICE_API_KEY && request.headers.get("Authorization") === "Bearer " + env.BLASTO_INVOICE_API_KEY),
      trusted: Boolean(env.BLASTO_PORTAL_API_KEY && request.headers.get("Authorization") === "Bearer " + env.BLASTO_PORTAL_API_KEY),
    });
    const { site } = access;
    if (access.limit_key) limit("ip", access.limit_key);
    const input = await request.json().catch(() => null);
    const body = facts(input, shapes.body);
    ask("form", { body });
    if (!access.trusted) {
      const challenge = await verifyTurnstile(turnstileToken(input), env, ip, access.actions);
      if (!challenge.ok) throw failure(challenge.error);
    }
    if (action === "portal") return await portal(access.trusted, env, input, body, site);
    const { account, issue, limit_key } = ask("account", { body, path, endpoint: action, trusted: access.trusted });
    if (issue) throw failure(issue);
    if (action === "trial") {
      ask("identityReady", { pepper: Boolean(pepper(env)) });
      const identity = ask("trialIdentity", { value: account.email, size: account.email.length });
      limit("email", path + ":" + identity.email);
    } else {
      limit("email", limit_key);
    }
    const { managed } = ask("cloudChoice", { body, enabled: cloudEnabled(env) });
    let quote = ask("quote", { endpoint: action, account, source: await source(env), body, origin: site,
      success: link(input.success_url, site), cancel: link(input.cancel_url, site) });
    if (managed) {
      quote = await managedOrder(env, quote, body, action);
      if (action === "trial") return await managedTrial(env, quote);
    }
    if (action === "invoice") return await invoice(env, quote, body);
    return await (action === "trial" ? trial(env, quote) : checkout(env, quote));
  } catch (error) {
    return error instanceof Response ? error : failure();
  }
}
