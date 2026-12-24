import { address, decide, headers, invoke, route } from "./blasto/blasto-runtime.mjs";
import { billingStore } from "./database.mjs";
import { turnstileToken, verifyTurnstile } from "./turnstile.mjs";

const policy = JSON.parse(invoke("policy"));
const products = [["pulse", "Blasto Pulse", 1900], ["vibe", "Blasto Vibe", 2900], ["bots", "Blasto Bots", 3900]]
  .map(([id, name, monthly_cents]) => ({ id, name, monthly_cents, annual_cents: Math.round(monthly_cents * 12 * .8) }));
const bundles = [
  { id: "builder", name: "Builder Bundle", products: ["pulse", "vibe"], bundle_discount_pct: 10 },
  { id: "operations", name: "Operations Bundle", products: ["vibe", "bots"], bundle_discount_pct: 15 },
  { id: "complete", name: "Blasto Complete", products: ["pulse", "vibe", "bots", "core"], bundle_discount_pct: 25 },
];
const day = 86400000;
const trials = new Map(), limits = new Map(), events = new Set(), licenses = new Map();
const encoder = new TextEncoder();

const version = JSON.parse(invoke("billing"));
function json(status, body) {
  return Response.json({ ...version, ...body }, { status, headers });
}
function fail(code, status = 400) {
  throw json(status, JSON.parse(invoke("billingError", code)));
}
function bound(store) {
  while (store.size > 5000) store.delete(store.keys().next().value);
}
function limit(key, max) {
  let entry = limits.get(key);
  if (!entry || entry.until <= Date.now()) {
    entry = { until: Date.now() + 600000, count: 0 };
    limits.set(key, entry);
    bound(limits);
  }
  if (++entry.count > max) fail("rate_limited", 429);
}
async function upstream(url, options = {}, timeout = 8000) {
  const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(timeout) });
  if (!response.ok) fail("upstream_error", 502);
  return response.json();
}
function admin(env, path, body) {
  return upstream(env.BLASTO_ADMIN_URL.replace(/\/+$/, "") + "/api/admin/licenses" + path, {
    method: "POST", body: JSON.stringify(body),
    headers: { Authorization: "Bearer " + env.BLASTO_ADMIN_API_KEY, "Content-Type": "application/json" },
  }).then(result => result.data);
}
function stripe(env, path, params) {
  const headers = { Authorization: "Bearer " + env.STRIPE_SECRET_KEY, "Stripe-Version": "2026-11-18.endive" };
  return upstream("https://api.stripe.com/v1/" + path, params
    ? { method: "POST", headers, body: new URLSearchParams(params) } : { headers });
}
function days(value) {
  return decide("days", { days: Number.isInteger(value) && value >= 0 && value <= 0xffffffff ? value : 0 });
}
function catalog(raw, env) {
  const rules = { ...policy, ...raw?.policy };
  if (!days(rules.default_trial_days)) throw Error();
  const items = raw ? raw.products : products;
  const groups = raw ? raw.bundles : bundles;
  const known = (list, id) => list.some(item => item.id === id);
  const plans = items.filter(p => known(products, p.id)).map(p => {
    const annual_cents = p.annual_cents ?? Math.round(p.monthly_cents * 12 * (100 - rules.annual_discount_pct) / 100);
    if (![p.monthly_cents, annual_cents].every(n => Number.isSafeInteger(n) && n > 0)) throw Error();
    return { id: p.id, name: p.name, monthly_cents: p.monthly_cents, annual_cents };
  });
  if (!plans.length) throw Error();
  const packs = groups.filter(b => known(bundles, b.id)).map(b => {
    const { id, name, products, bundle_discount_pct } = b;
    function price(field) {
      const sum = products.reduce((total, key) => key === "core" ? total : total + plans.find(p => p.id === key)[field], 0);
      const amount = Math.round(sum * (100 - bundle_discount_pct) / 100);
      if (!Number.isSafeInteger(amount) || amount <= 0) throw Error();
      return amount;
    }
    return { id, name, products, bundle_discount_pct, monthly_cents: price("monthly_cents"), annual_cents: price("annual_cents") };
  });
  const deals = [...(raw?.deals ?? []), ...JSON.parse(env.BLASTO_PROMOS || "[]")]
    .map(d => ({ code: d.code?.trim().toUpperCase(), discount_pct: d.discount_pct ?? d.percent_off,
      active: d.active !== false && (!d.expires_at || Date.parse(d.expires_at) > Date.now()) }))
    .filter(d => d.active && d.code && d.discount_pct > 0 && d.discount_pct <= 100);
  return { source: raw ? "admin" : "fallback", currency: "usd", policy: rules, products: plans, bundles: packs, deals,
    trial: { default_days: rules.default_trial_days, card_upfront_supported: !["false", "0"].includes(String(env.BLASTO_TRIAL_CARD_UPFRONT)), default_mode: "no_card" },
    stripe_configured: Boolean(env.STRIPE_SECRET_KEY) };
}
async function load(env) {
  if (env.BLASTO_ADMIN_URL) {
    try {
      const { data } = await upstream(env.BLASTO_ADMIN_URL.replace(/\/+$/, "") + "/api/billing/catalog", {}, 2500);
      return catalog(data, env);
    } catch { /* The public catalog can be unavailable independently of provisioning. */ }
  }
  return catalog(null, env);
}
function promo(data, value) {
  if (value === undefined || value === "") return null;
  const deal = typeof value === "string" && data.deals.find(d => d.code === value.trim().toUpperCase());
  if (!deal) fail("invalid_promo");
  return { valid: true, code: deal.code, discount_pct: deal.discount_pct };
}
function email(value) {
  if (!decide("email", address(value))) fail("invalid_email");
  return value.trim().toLowerCase();
}
function fieldSize(value) {
  return typeof value === "string" && value.trim() && !/[\x00-\x1f]/.test(value) ? value.length : 0;
}
function redirect(value, origin) {
  if (typeof value !== "string") fail("invalid_url");
  let url;
  try { url = new URL(value, origin); } catch { fail("invalid_url"); }
  if (!decide("destination", { value: value.slice(0, 8).toWellFormed(), site: origin, origin: url.origin,
    credentials: Boolean(url.username || url.password) })) fail("invalid_url");
  return url.href;
}
function onboarding(env) {
  return { web_url: env.BLASTO_WEB_URL || "/pulse/",
    mobile_apps: {
      vibe: env.BLASTO_VIBE_MOBILE_URL || env.BLASTO_VIBE_APP_URL || "/vibe/",
      bots: env.BLASTO_BOTS_MOBILE_URL || env.BLASTO_BOTS_APP_URL || "/bots/",
    },
    next_steps: ["open_web", "install_vibe", "install_bots"] };
}
function provision(env, account, plan, duration_days) {
  const { email, name, company, products } = account;
  return admin(env, "", { plan, email, name, company, duration_days, entitlements: { products }, send_email: true });
}
let warnedOffline = false;
async function checkInvite(env, code, redeemEmail) {
  const offline = env.BLASTO_INVITE_CODES?.trim();
  if (offline) {
    if (!warnedOffline) console.warn("BLASTO_INVITE_CODES offline/CI override active. Admin invite checks are disabled.");
    warnedOffline = true;
    if (!offline.split(",").some(item => item.trim().toUpperCase() === code)) fail("INVITE_INVALID", 404);
    return;
  }

  const secret = env.BLASTO_INVITE_SERVICE_SECRET?.trim();
  if (!secret) fail("INVITE_SERVICE_UNAVAILABLE", 503);
  const origin = env.ADMIN_API_URL || env.BLASTO_ADMIN_URL || "https://admin.blasto.dev";
  const headers = { "Content-Type": "application/json" };
  if (redeemEmail) headers["X-Blasto-Service-Secret"] = secret;
  const action = redeemEmail ? "redeem" : "validate";
  let response, result;
  try {
    response = await fetch(new URL("/api/v1/invites/" + action, origin).href, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000), headers,
      body: JSON.stringify(redeemEmail ? { code, email: redeemEmail, product: "website" } : { code }),
    });
    result = await response.json();
  } catch {
    fail("INVITE_SERVICE_UNAVAILABLE", 503);
  }
  if (response.ok && result?.ok === true && result.data?.valid !== false) return;
  const error = result?.error?.code ?? result?.error;
  if (typeof error !== "string" || error.includes("\0") || Number(invoke("inviteStatus", error)) !== response.status) fail("INVITE_SERVICE_UNAVAILABLE", 503);
  if (error === "RATE_LIMITED" && response.headers.has("Retry-After")) {
    const limited = json(429, { ok: false, error: { code: error } });
    limited.headers.set("Retry-After", response.headers.get("Retry-After"));
    throw limited;
  }
  fail(error, response.status);
}

async function trial(env, account, duration, deal, code) {
  if (!days(duration)) fail("invalid_trial_days");
  const key = account.email + ":" + account.selection;
  const now = Date.now();
  if (trials.get(key) > now) fail("trial_already_started", 409);
  trials.set(key, now + duration * day);
  bound(trials);
  try {
    await checkInvite(env, code, account.email);
    const hash = await crypto.subtle.digest("SHA-256", encoder.encode(key));
    const suffix = Array.from(new Uint8Array(hash).slice(0, 12), n => n.toString(16).padStart(2, "0")).join("");
    const live = env.BLASTO_ADMIN_URL && env.BLASTO_ADMIN_API_KEY;
    const result = live ? await provision(env, account, "trial", duration) :
      { tenant_id: "ws_" + suffix, license: { id: "lic_" + suffix } };
    if (!result?.license?.id || !result.tenant_id) fail("provision_failed", 502);
    return json(201, { ok: true, mode: live ? "admin" : "sandbox", trial: {
      id: "trial_" + suffix, tenant_id: result.tenant_id, workspace_id: result.tenant_id, license_id: result.license.id,
      status: "trial", plan: "trial", selection: account.selection, products: account.products,
      started_at: new Date(now).toISOString(), expires_at: new Date(now + duration * day).toISOString(),
      trial_days: duration, promo_applied: deal?.code ?? null,
    }, onboarding: onboarding(env) });
  } catch (error) {
    trials.delete(key);
    throw error;
  }
}
async function checkout(env, body, account, plan, data, deal, origin, code) {
  const { interval, include_trial = false } = body;
  const error = invoke("checkout", JSON.stringify({
    interval: typeof interval === "string" ? interval.toWellFormed() : "", supported: data.trial.card_upfront_supported,
    trial: include_trial === true ? "yes" : include_trial === false ? "no" : "invalid",
  }));
  const checkoutErrors = ["invalid_interval", "invalid_trial"];
  if (error !== "ok") fail(checkoutErrors.includes(error) ? error : "policy_error", checkoutErrors.includes(error) ? 400 : 500);
  const amount = Math.round(plan[interval + "_cents"] * (100 - (deal?.discount_pct ?? 0)) / 100);
  const duration = include_trial ? data.trial.default_days : 0;
  const site = origin + (account.locale === "es" ? "/es" : "");
  const success = body.success_url === undefined ? site + "/signup/success/?session_id={CHECKOUT_SESSION_ID}&mode=stripe&plan=" + plan.id : redirect(body.success_url, origin);
  const cancel = body.cancel_url === undefined ? site + "/signup/cancel/?plan=" + plan.id : redirect(body.cancel_url, origin);
  await checkInvite(env, code);
  const ref = crypto.randomUUID();
  const summary = { ...decide("summary", { live: Boolean(env.STRIPE_SECRET_KEY), days: duration }),
    amount_cents: amount, onboarding: onboarding(env) };
  if (!env.STRIPE_SECRET_KEY) {
    await checkInvite(env, code, account.email);
    const session_id = "cs_test_" + ref;
    return json(200, { ...summary, session_id,
      checkout_url: site + "/signup/success/?session_id=" + session_id + "&mode=mock&plan=" + plan.id + "&interval=" + interval });
  }
  const params = { mode: "subscription", customer_email: account.email, client_reference_id: ref,
    success_url: success, cancel_url: cancel, locale: account.locale, "line_items[0][quantity]": 1 };
  const price = env["STRIPE_PRICE_" + plan.id.toUpperCase() + "_" + interval.toUpperCase()];
  if (price && !deal) params["line_items[0][price]"] = price;
  else {
    const prefix = "line_items[0][price_data]";
    params[prefix + "[currency]"] = "usd";
    params[prefix + "[unit_amount]"] = amount;
    params[prefix + "[product_data][name]"] = plan.name;
    params[prefix + "[product_data][description]"] = account.products.join(" + ");
    params[prefix + "[recurring][interval]"] = interval === "annual" ? "year" : "month";
  }
  if (!deal) params.allow_promotion_codes = "true";
  if (duration) params["subscription_data[trial_period_days]"] = duration;
  const metadata = { workspace_name: account.company, selection: plan.id, products: account.products.join(","),
    interval, locale: account.locale, promo_code: deal?.code || "", name: account.name, email: account.email };
  for (const [key, value] of Object.entries(metadata)) {
    params["metadata[" + key + "]"] = value;
    params["subscription_data[metadata][" + key + "]"] = value;
  }
  params["metadata[invite_code]"] = code;
  params["subscription_data[metadata][invite_required]"] = "true";
  const session = await stripe(env, "checkout/sessions", params);
  if (!session.id || !session.url) fail("upstream_error", 502);
  return json(200, { ...summary, session_id: session.id, checkout_url: session.url });
}

async function portal(trusted, env, body, origin) {
  let customer = body.customer_id;
  if (customer !== undefined && (typeof customer !== "string" || !/^cus_[a-zA-Z0-9]+$/.test(customer))) fail("invalid_customer");
  const address = !customer || body.email !== undefined ? email(body.email) : null;
  const return_url = redirect(body.return_url === undefined ? "/signup/" : body.return_url, origin);
  if (!env.STRIPE_SECRET_KEY) return json(200, { ok: true, mode: "mock", portal_url: origin + "/signup/?portal=mock" });
  // A customer identifier isn't a credential. Browser callers must verify ownership at Stripe.
  if (!trusted) {
    if (!env.STRIPE_PORTAL_LOGIN_URL) fail("portal_login_required", 401);
    const login = new URL(env.STRIPE_PORTAL_LOGIN_URL);
    if (login.origin !== "https://billing.stripe.com") fail("portal_unavailable", 503);
    if (address) login.searchParams.set("prefilled_email", address);
    return json(200, { ok: true, mode: "login", portal_url: login.href });
  }
  if (!customer) {
    const matches = await stripe(env, "customers?limit=2&email=" + encodeURIComponent(address));
    if (matches.data.length !== 1) fail("ambiguous_customer", 409);
    customer = matches.data[0].id;
  }
  const session = await stripe(env, "billing_portal/sessions", { customer, return_url });
  return json(200, { ok: true, mode: "stripe", portal_url: session.url });
}

async function verify(raw, header, secret) {
  if (!secret || !header) fail("invalid_signature");
  const parts = header.split(",").map(part => part.trim());
  const time = parts.find(part => part.startsWith("t="))?.slice(2);
  if (!/^\d+$/.test(time) || Math.abs(Math.floor(Date.now() / 1000) - Number(time)) > 300) fail("invalid_signature");
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const part of parts) {
    if (!/^v1=[a-f0-9]{64}$/i.test(part)) continue;
    const signature = Uint8Array.from(part.slice(3).match(/../g), hex => parseInt(hex, 16));
    if (await crypto.subtle.verify("HMAC", key, signature, encoder.encode(time + "." + raw))) return;
  }
  fail("invalid_signature");
}
const syncing = new Set();
const redeemed = new Set();

async function redeemCheckout(env, sub, code, email) {
  const key = "invite-redeemed:" + sub;
  try {
    if (typeof code !== "string" || !code.trim()) fail("INVITE_REQUIRED");
    if (redeemed.has(key) || await billingStore(env)?.get(key)) return;
    await checkInvite(env, code.trim().toUpperCase(), email);
    redeemed.add(key);
    bound(redeemed);
    await billingStore(env)?.put(key, "1", { expirationTtl: 604800 });
  } catch (error) {
    const reason = error instanceof Response ? (await error.clone().json()).error.code : "INVITE_SERVICE_UNAVAILABLE";
    console.error("Stripe invite redemption failed", sub, reason);
    throw error;
  }
}

async function sync(env, event, sub) {
  const obj = event.data.object;
  const meta = obj.metadata || {};
  const action = invoke("event", JSON.stringify({
    kind: event.type, status: typeof obj.status === "string" ? obj.status : "",
    unpaid: obj.payment_status === "unpaid", invited: meta.invite_required === "true",
  }));
  if (!["pending", "ignored", "provision", "suspended", "revoked", "active"].includes(action)) fail("policy_error", 500);
  if (action === "pending" || action === "ignored") return action;
  if (!env.BLASTO_ADMIN_URL || !env.BLASTO_ADMIN_API_KEY) return action;
  const key = "subscription:" + sub;
  const store = billingStore(env);
  const stored = store && await store.get(key);
  const id = licenses.get(key) || stored || meta.license_id;
  if (id && store && !stored && sub) await store.put(key, String(id));
  if (id && action === "provision") return "linked";
  if (!id && action === "provision") {
    const plan = [...products, ...bundles].find(p => p.id === meta.selection);
    if (!plan || !sub || !meta.workspace_name) return "ignored";
    const account = { email: email(obj.customer_details?.email || obj.customer_email || meta.email),
      name: meta.name || obj.customer_details?.name || meta.workspace_name, company: meta.workspace_name,
      products: plan.products || [plan.id] };
    if (event.type.startsWith("checkout.session.")) {
      await redeemCheckout(env, sub, meta.invite_code, account.email);
    }
    const result = await provision(env, account, "paid", meta.interval === "annual" ? 366 : 31);
    if (!result?.license?.id) fail("provision_failed", 502);
    licenses.set(key, result.license.id);
    bound(licenses);
    if (store) await store.put(key, String(result.license.id));
  } else {
    if (!id) fail("license_not_linked", 503);
    await admin(env, "/" + encodeURIComponent(id) + "/status", { status: action });
  }
  return action;
}
async function webhook(request, env, seen) {
  const raw = await request.text();
  await verify(raw, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET);
  let event;
  try { event = JSON.parse(raw); } catch { fail("invalid_event"); }
  if (!event?.id || typeof event.id !== "string" || typeof event.type !== "string" || !event.data?.object) fail("invalid_event");
  const obj = event.data.object;
  const ref = event.type.startsWith("customer.subscription.") ? obj.id : obj.subscription ?? obj.parent?.subscription_details?.subscription;
  const sub = ref?.id || ref;
  const key = "event:" + event.id;
  const store = billingStore(env);
  const persisted = await store?.get(key);
  if (seen.has(event.id) || persisted) return json(200, { received: true, duplicate: true });
  const lock = sub || event.id;
  if (syncing.has(lock)) fail("sync_in_progress", 503);
  syncing.add(lock);
  try {
    const action = await sync(env, event, sub);
    await store?.put(key, "1", { expirationTtl: 604800 });
    seen.add(event.id);
    bound(seen);
    return json(200, { received: true, action });
  } finally { syncing.delete(lock); }
}

async function status(env, id) {
  if (!decide("session", { configured: Boolean(env.STRIPE_SECRET_KEY), id: id || "" })) fail("invalid_session");
  const session = await stripe(env, "checkout/sessions/" + id + "?expand[]=subscription");
  const sub = session.subscription;
  if (session.status !== "complete" || !sub?.id || !session.metadata?.selection) fail("pending", 409);
  const key = "subscription:" + sub.id;
  const license_id = licenses.get(key) || await billingStore(env)?.get(key);
  const end = sub.trial_end && sub.status === "trialing" ? sub.trial_end : sub.items?.data?.[0]?.current_period_end;
  return json(200, { mode: "stripe", session_id: id, status: sub.status, license_id,
    selection: session.metadata.selection, company: session.metadata.workspace_name,
    started_at: sub.start_date * 1000, expires_at: end ? end * 1000 : null, onboarding: onboarding(env) });
}

export async function handleBillingApi(request, env = {}, seen = events, action = route(request)) {
  try {
    const url = new URL(request.url);
    const path = url.pathname;
    if (action === "status") return await status(env, url.searchParams.get("session_id"));
    if (action === "plans") {
      const data = await load(env);
      if (url.searchParams.has("promo")) data.promo = promo(data, url.searchParams.get("promo"));
      return json(200, data);
    }
    if (action === "method_not_allowed") fail(action, 405);
    if (action === "stripe") return await webhook(request, env, seen);
    if (!["trial", "checkout", "portal"].includes(action)) fail("not_found", 404);
    const origin = env.BLASTO_SITE_URL ? new URL(env.BLASTO_SITE_URL).origin : url.origin;
    const access = invoke("access", JSON.stringify({
      endpoint: action, site: origin, origin: request.headers.get("Origin") || "", supplied: request.headers.has("Origin"),
      trusted: Boolean(env.BLASTO_PORTAL_API_KEY && request.headers.get("Authorization") === "Bearer " + env.BLASTO_PORTAL_API_KEY),
    }));
    if (access === "invalid_origin") fail(access, 403);
    const expected = JSON.parse(access);
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) limit(path + ":" + ip, 20);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) fail("invalid_request");
    if (expected.length) {
      const challenge = await verifyTurnstile(turnstileToken(body), env, ip, expected);
      if (!challenge.ok) fail(challenge.error, challenge.status);
    }
    if (action === "portal") return await portal(!expected.length, env, body, origin);
    const invite = body.invite_code ?? body.inviteCode;
    const error = invoke("signup", JSON.stringify({
      invite: typeof invite === "string" && Boolean(invite.trim()), address: address(body.email),
      name: fieldSize(body.name), company: fieldSize(body.company),
    }));
    const invalid = ["INVITE_REQUIRED", "invalid_email", "invalid_name", "invalid_company"];
    if (error !== "ok") fail(invalid.includes(error) ? error : "policy_error", invalid.includes(error) ? 400 : 500);
    const code = invite.trim().toUpperCase();
    const account = { email: body.email.trim().toLowerCase(), name: body.name.trim(), company: body.company.trim(),
      selection: body.selection, locale: body.locale === undefined ? "en" : body.locale };
    limit(path + ":" + account.email, 8);
    if (typeof account.locale !== "string" || account.locale.includes("\0") || !invoke("locale", account.locale)) fail("invalid_locale");
    const data = await load(env);
    const plan = [...data.products, ...data.bundles].find(p => p.id === body.selection);
    if (!plan) fail("invalid_selection");
    account.products = plan.products || [plan.id];
    const deal = promo(data, body.promo_code);
    if (action === "trial") return await trial(env, account, body.trial_days === undefined ? data.trial.default_days : body.trial_days, deal, code);
    return await checkout(env, body, account, plan, data, deal, origin, code);
  } catch (error) {
    return error instanceof Response ? error : json(502, { ok: false, error: { code: "upstream_error" } });
  }
}
