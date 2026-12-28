import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { handleBillingApi } from "./billing-api.mjs";
import { copy, formatDate, includedLabels } from "./public/signup/signup.js";

const account = { invite_code: "CI-TEST", name: "Ana Ruiz", email: "ana@example.org", company: "Studio", selection: "pulse" };
const turnstile = { TURNSTILE_SITE_KEY: "site-key", TURNSTILE_SECRET_KEY: "secret-key" };
const tokens = { "signup/trial": "ok:trial", "signup/checkout": "ok:signup", "billing/portal": "ok:portal" };
function siteverify(options) {
  const token = new URLSearchParams(options?.body).get("response") || "";
  if (!token.startsWith("ok:")) return { success: false };
  const [, action, hostname] = token.split(":");
  return { success: true, action, hostname: hostname || "blasto.dev" };
}
function isSiteverify(url) {
  return String(url).includes("/turnstile/v0/siteverify");
}
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (url, options) => isSiteverify(url) ? Response.json(siteverify(options)) : nativeFetch(url, options);
const admin = { BLASTO_ADMIN_URL: "https://admin.example.org", BLASTO_ADMIN_API_KEY: randomUUID() };
const stripe = { STRIPE_SECRET_KEY: randomUUID(), STRIPE_WEBHOOK_SECRET: randomUUID() };
const promos = { BLASTO_PROMOS: JSON.stringify([{ code: "TEST", discount_pct: 10 }]) };
const license = { data: { license: { id: "lic_1" }, license_key: randomUUID(), tenant_id: "ws_1" } };
async function call(path, body, env = {}, status = 200, headers = {}, seen, handler = handleBillingApi) {
  const payload = body && typeof body === "object" && !Array.isArray(body) && path !== "webhooks/stripe"
    ? { "cf-turnstile-response": tokens[path] || "ok:signup", ...body } : body;
  const req = new Request("https://blasto.dev/api/" + path, payload === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json", ...headers },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
  const response = await handler(req, { BLASTO_INVITE_CODES: "CI-TEST, SECOND", IDENTITY_PEPPER: "ci-pepper", ...turnstile, ...env }, seen);
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  assert.equal(data.api_version, "2026-12-01");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  return data;
}
function mock(t, handler) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    url = String(url);
    if (isSiteverify(url)) return Response.json(siteverify(options));
    calls.push({ url, ...options });
    return Response.json(handler(url, options));
  });
  return calls;
}
test("catalog defaults, annual prices, live deals, configured promos and timeout fallback", async t => {
  const data = await call("billing/plans");
  assert.equal(data.source, "fallback");
  assert.deepEqual(data.products.map(p => [p.monthly_cents, p.annual_cents]), [[1900,18240],[2900,27840],[3900,37440]]);
  assert.equal(data.trial.default_days, 14);
  assert.equal((await call("billing/plans?promo=test", undefined, promos)).promo.discount_pct, 10);
  await call("billing/plans?promo=absent", undefined, {}, 400);
  const calls = mock(t, () => ({ data: { ...data, policy: { default_trial_days: 21 }, deals: [{ code: "TEAM", discount_pct: 15 }] } }));
  const live = await call("billing/plans?promo=team", undefined, admin);
  assert.equal(live.source, "admin");
  assert.equal(live.promo.discount_pct, 15);
  assert.equal(live.trial.default_days, 21);
  assert.equal(calls[0].url, admin.BLASTO_ADMIN_URL + "/api/billing/catalog");
  assert.ok(calls[0].signal);
  globalThis.fetch.mock.mockImplementation(() => { throw Error("timeout"); });
  assert.equal((await call("billing/plans", undefined, admin)).source, "fallback");
});
test("reject invalid input and unsafe redirects", async () => {
  for (const patch of [{ email:"missing" }, { company:" " }, { name:0 }, { locale:"fr" }, { trial_days:0 }, { trial_days:61 }, { selection:"core" }]) {
    await call("signup/trial", { ...account, email:randomUUID()+"@example.org", ...patch }, {}, 400);
  }
  for (const patch of [{ interval:"week" }, { include_trial:1 }, { success_url:"https://blasto.dev.evil.test/" },
    { cancel_url:"//example.org" }, { promo_code:"unknown" }]) {
    await call("signup/checkout", { ...account, email:randomUUID()+"@example.org", interval:"annual", ...patch }, {}, 400);
  }
});
test("sandbox trial, normalized duplicate protection and separate plan", async () => {
  const data = await call("signup/trial", account, {}, 201);
  assert.equal(data.mode, "sandbox");
  assert.equal(Date.parse(data.trial.expires_at)-Date.parse(data.trial.started_at), 14*86400000);
  assert.equal(data.onboarding.web_url, "/pulse/");
  assert.deepEqual(data.onboarding.mobile_apps, { vibe: "/vibe/", bots: "/bots/" });
  const duplicate = await call("signup/trial", { ...account, email:" ANA@example.org " }, {}, 409);
  assert.equal(duplicate.error.code, "trial_already_started");
  const second = await call("signup/trial", { ...account, selection:"builder" }, {}, 201);
  assert.deepEqual(second.trial.products, ["pulse","vibe"]);
});
test("trial reservation treats plus aliases and Gmail dots as the same email", async () => {
  const first = { ...account, email: "Casey.Lee+trial@gmail.com" };
  await call("signup/trial", first, {}, 201);
  const alias = await call("signup/trial", { ...first, email: "caseylee@googlemail.com" }, {}, 409);
  assert.equal(alias.error.code, "trial_already_started");
  await call("signup/trial", { ...account, email: "casey+other@example.org" }, {}, 201);
  const tagged = await call("signup/trial", { ...account, email: "casey@example.org" }, {}, 409);
  assert.equal(tagged.error.code, "trial_already_started");
  const disposable = await call("signup/trial", { ...account, email: "casey@mailinator.com" }, {}, 400);
  assert.equal(disposable.error.code, "disposable_email");
  await call("signup/trial", { ...account, email: "staff@nus.edu.sg" }, {}, 201);
});
test("trial links prefer mobile URLs and fall back to legacy app URLs", async () => {
  const legacy = { BLASTO_VIBE_APP_URL: "https://example.org/vibe", BLASTO_BOTS_APP_URL: "https://example.org/bots" };
  const mobile = { BLASTO_VIBE_MOBILE_URL: "https://example.org/vibe-mobile", BLASTO_BOTS_MOBILE_URL: "https://example.org/bots-mobile" };
  const trial = env => call("signup/trial", { ...account, email: randomUUID() + "@example.org" }, env, 201);
  const old = await trial(legacy);
  assert.deepEqual(old.onboarding.mobile_apps, { vibe: legacy.BLASTO_VIBE_APP_URL, bots: legacy.BLASTO_BOTS_APP_URL });
  const current = await trial({ ...legacy, ...mobile });
  assert.deepEqual(current.onboarding.mobile_apps, { vibe: mobile.BLASTO_VIBE_MOBILE_URL, bots: mobile.BLASTO_BOTS_MOBILE_URL });
});
test("admin trial sends entitlements and never exposes license key", async t => {
  const calls = mock(t, () => license);
  const result = await call("signup/trial", { ...account, selection:"complete", trial_days:7 }, admin, 201);
  assert.equal(result.trial.license_id, "lic_1");
  assert.ok(!JSON.stringify(result).includes(license.data.license_key));
  assert.equal(calls[1].url, admin.BLASTO_ADMIN_URL + "/api/admin/licenses");
  assert.equal(calls[1].headers.Authorization, "Bearer " + admin.BLASTO_ADMIN_API_KEY);
  assert.deepEqual(JSON.parse(calls[1].body), { plan:"trial", name:account.name, email:account.email, company:"Studio",
    duration_days:7, entitlements:{ products:["pulse","vibe","bots","core","command-center"] }, send_email:true });
});
test("Complete labels each included product on signup and trial forms", async () => {
  const catalog = await call("billing/plans");
  const complete = catalog.bundles.find(plan => plan.id === "complete");
  for (const lang of ["en", "es"]) {
    assert.equal(includedLabels(complete, catalog, lang),
      "Blasto Pulse + Blasto Vibe + Blasto Bots + Blasto Core + Blasto Command Center");
    assert.equal(includedLabels({ products:["new-product"] }, catalog, lang), "new-product");
  }
});

test("top-level Admin catalog and license support older Complete product lists", async t => {
  const catalog = await call("billing/plans");
  const complete = catalog.bundles.find(b => b.id === "complete");
  complete.products = ["pulse", "vibe", "bots", "core"];
  const calls = mock(t, url => url.endsWith("/catalog")
    ? { ...catalog, ok:true, policy:{ default_trial_days:21 } }
    : { ok:true, ...license.data });
  const result = await call("signup/trial", { ...account, selection:"complete", email:"live@example.org" }, admin, 201);
  assert.equal(result.trial.trial_days, 21);
  assert.equal(result.trial.tenant_id, "ws_1");
  assert.equal(result.trial.license_id, "lic_1");
  assert.ok(!JSON.stringify(result).includes(license.data.license_key));
  assert.deepEqual(JSON.parse(calls[1].body).entitlements.products, [...complete.products, "command-center"]);
});
test("IP and email windows", async () => {
  for (let i=0; i<21; i++) await call("signup/trial", {}, {}, i<20 ? 400 : 429, { "CF-Connecting-IP":"192.0.2.1" });
  for (let i=0; i<9; i++) await call("signup/trial", { ...account, email:"limited@example.org", selection:"missing" }, {}, i<8 ? 400 : 429);
});
test("mock checkout prices, bundle rounding and promo", async () => {
  for (const [selection, monthly, annual] of [["pulse",1900,18240],["builder",4320,41472],["operations",5780,55488],["complete",6525,62640]]) {
    for (const [interval, amount] of [["monthly",monthly],["annual",annual]]) {
      const result = await call("signup/checkout", { ...account, selection, interval, email:selection+"@example.org" });
      assert.equal(result.amount_cents, amount);
      assert.equal(result.mode, "mock");
      assert.match(result.session_id, /^cs_test_/);
      assert.ok(result.checkout_url.includes("mode=mock&plan="+selection));
    }
  }
  const deal = await call("signup/checkout", { ...account, selection:"operations", interval:"annual", promo_code:"TEST" }, promos);
  assert.equal(deal.amount_cents, 49939);
  assert.ok(deal.checkout_url.startsWith("https://blasto.dev/signup/success/?"));
  const spanish = await call("signup/checkout", { ...account, interval:"annual", locale:"es" });
  assert.ok(spanish.checkout_url.startsWith("https://blasto.dev/es/signup/success/?"));
});
test("Stripe subscription payload, card trial, override and status lookup", async t => {
  const calls = mock(t, url => url.includes("?expand") ? { status:"complete", subscription:{ id:"sub_a", status:"active", start_date:123 },
    metadata:{ selection:"bots", workspace_name:"Studio" } } : { id:"cs_test_123456789", url:"https://checkout.stripe.com/test" });
  const body = { ...account, selection:"bots", interval:"annual", include_trial:true, locale:"es" };
  const result = await call("signup/checkout", body, stripe);
  assert.equal(result.mode, "stripe");
  assert.equal(calls[0].url, "https://api.stripe.com/v1/checkout/sessions");
  assert.equal(calls[0].headers.Authorization, "Bearer "+stripe.STRIPE_SECRET_KEY);
  const form = Object.fromEntries(calls[0].body);
  for (const [key, value] of Object.entries({ mode:"subscription", customer_email:account.email, allow_promotion_codes:"true",
    "line_items[0][price_data][unit_amount]":"37440", "line_items[0][price_data][recurring][interval]":"year",
    "line_items[0][price_data][product_data][name]":"Blasto Bots", "subscription_data[trial_period_days]":"14",
    "metadata[invite_code]":account.invite_code, "subscription_data[metadata][invite_required]":"true",
    "metadata[workspace_name]":"Studio", "subscription_data[metadata][selection]":"bots", "metadata[locale]":"es" })) assert.equal(form[key], value);
  assert.ok(form.success_url.startsWith("https://blasto.dev/es/signup/success/?session_id={CHECKOUT_SESSION_ID}"));
  assert.equal(form.cancel_url, "https://blasto.dev/es/signup/cancel/?plan=bots");
  await call("signup/checkout", body, { ...stripe, STRIPE_PRICE_BOTS_ANNUAL:"price_example" });
  assert.equal(calls[1].body.get("line_items[0][price]"), "price_example");
  assert.equal((await call("signup/status?session_id="+result.session_id, undefined, stripe)).status, "active");
});
const seen = new Set();
function webhook(type, object, id, env = stripe, status = 200, age = 0, bad = false) {
  return signedWebhook(handleBillingApi, type, object, id, env, status, age, bad);
}
function signedWebhook(handler, type, object, id, env, status = 200, age = 0, bad = false, created) {
  const raw = JSON.stringify({ id, type, created, data:{ object } }, null, 2);
  const time = Math.floor(Date.now()/1000) - age;
  const sig = createHmac("sha256", stripe.STRIPE_WEBHOOK_SECRET).update(time+"."+raw).digest("hex");
  return call("webhooks/stripe", raw, env, status, { "Stripe-Signature":"t="+time+",v1="+(bad ? "0".repeat(64) : sig) }, seen, handler);
}
test("webhooks reject missing, invalid and expired signatures and deduplicate valid events", async () => {
  await call("webhooks/stripe", {}, stripe, 400);
  await webhook("invoice.payment_failed", {}, "evt_1", stripe, 400, 0, true);
  await webhook("invoice.payment_failed", {}, "evt_1", stripe, 400, 310);
  assert.equal((await webhook("invoice.payment_failed", {}, "evt_1")).action, "suspended");
  assert.equal((await webhook("invoice.payment_failed", {}, "evt_1")).duplicate, true);
});
test("Admin sync retries failed provisioning, links subscription once and applies statuses", async t => {
  const env = { ...stripe, ...admin };
  const metadata = { email:account.email, workspace_name:"Studio", selection:"builder" };
  const session = { subscription:"sub_1", metadata:{ ...metadata, invite_code:account.invite_code } };
  const sub = { id:"sub_1", metadata };
  let fail = true;
  const calls = mock(t, () => { if (fail) throw Error(); return license; });
  await webhook("checkout.session.completed", session, "evt_2", env, 502);
  fail = false;
  await webhook("checkout.session.completed", session, "evt_2", env);
  await webhook("customer.subscription.created", sub, "evt_3", env);
  await webhook("customer.subscription.updated", { ...sub, status:"active" }, "evt_4", env);
  await webhook("invoice.payment_failed", { parent:{subscription_details:{subscription:"sub_1"}} }, "evt_5", env);
  await webhook("customer.subscription.deleted", sub, "evt_6", env);
  const delayed = { subscription:sub.id, period_end:Math.floor(Date.now()/1000) + 86400 };
  assert.equal((await webhook("invoice.paid", delayed, "evt_after_deletion", env)).action, "ignored");
  assert.equal(JSON.parse(calls[1].body).plan, "pro");
  assert.deepEqual(calls.slice(2).map(c => JSON.parse(c.body).status), ["active","suspended_unpaid","revoked"]);
  assert.ok(calls.slice(2).every(c => c.url.endsWith("/licenses/lic_1/status")));
});
test("portal mock, validation, public login and authorized Stripe session", async t => {
  const body = { customer_id:"cus_example" };
  await call("billing/portal", { customer_id:"other" }, {}, 400);
  await call("billing/portal", { ...body, return_url:"https://example.org" }, {}, 400);
  assert.equal((await call("billing/portal", { email:account.email })).mode, "mock");
  const calls = mock(t, url => url.includes("customers?") ? { data:[{ id:body.customer_id }] } : { url:"https://billing.stripe.com/session" });
  const env = { ...stripe, BLASTO_PORTAL_API_KEY:randomUUID() };
  await call("billing/portal", body, env, 401);
  assert.equal((await call("billing/portal", body, { ...env, STRIPE_PORTAL_LOGIN_URL:"https://billing.stripe.com/p/login/example" })).mode, "login");
  assert.equal(calls.length, 0);
  const result = await call("billing/portal", { email:account.email }, env, 200, { Authorization:"Bearer "+env.BLASTO_PORTAL_API_KEY });
  assert.equal(result.mode, "stripe");
  assert.equal(calls[1].url, "https://api.stripe.com/v1/billing_portal/sessions");
  assert.equal(calls[1].body.get("customer"), body.customer_id);
});
test("translation parity and localized times", () => {
  assert.deepEqual(Object.keys(copy.en).sort(), Object.keys(copy.es).sort());
  for (const lang of ["en","es"]) {
    const date = new Date("2026-12-20T12:00:00Z");
    assert.equal(formatDate(date, lang), new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-ES", {dateStyle:"long",timeStyle:"short"}).format(date));
  }
});

test("card trial switch and recurring promo cannot stack Stripe discounts", async t => {
  const body = { ...account, email:"promo@example.org", selection:"builder", interval:"monthly", include_trial:true };
  await call("signup/checkout", body, { BLASTO_TRIAL_CARD_UPFRONT:"false" }, 400);
  const calls = mock(t, () => ({ id:"cs_example", url:"https://checkout.stripe.com/test" }));
  await call("signup/checkout", { ...body, promo_code:"TEST" }, { ...stripe, ...promos, STRIPE_PRICE_BUILDER_MONTHLY:"price_example" });
  const form = calls[0].body;
  assert.equal(form.get("line_items[0][price_data][unit_amount]"), "3888");
  assert.equal(form.get("line_items[0][price_data][recurring][interval]"), "month");
  assert.equal(form.has("allow_promotion_codes"), false);
  assert.equal(form.has("line_items[0][price]"), false);
});

test("subscription-first delivery and persistent event records", async t => {
  const records = new Map();
  const env = { ...stripe, ...admin, BILLING_KV:{
    get: key => records.get(key), put: (key, value) => records.set(key, value),
  } };
  const calls = mock(t, () => license);
  const metadata = { email:account.email, workspace_name:"Studio", selection:"complete", interval:"annual" };
  const sub = { id:"sub_first", status:"trialing", metadata };
  await webhook("customer.subscription.created", sub, "evt_first", env);
  seen.delete("evt_first");
  assert.equal((await webhook("customer.subscription.created", sub, "evt_first", env)).duplicate, true);
  await webhook("checkout.session.completed", { subscription:sub.id, metadata }, "evt_checkout", env);
  const request = JSON.parse(calls[0].body);
  assert.equal(request.plan, "pro");
  assert.equal(request.duration_days, 366);
  assert.deepEqual(request.entitlements.products, ["pulse","vibe","bots","core","command-center"]);
  assert.equal(records.get("subscription:sub_first"), "lic_1");
  assert.equal(calls.length, 1);
});

const inviteEnv = { BLASTO_INVITE_CODES: "", BLASTO_INVITE_SERVICE_SECRET: randomUUID(), ADMIN_API_URL: "https://invites.test/" };
test("trial and checkout fail closed before creating access or a session", async t => {
  let error, status;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (isSiteverify(url)) return Response.json(siteverify(options));
    if (!error) throw Error("offline");
    return Response.json({ ok:false, error }, { status });
  });
  for (const path of ["signup/trial", "signup/checkout"]) {
    const body = { ...account, interval:"monthly", email:randomUUID()+"@example.org" };
    for (const invite_code of [undefined, " "]) {
      assert.equal((await call(path, { ...body, invite_code }, {}, 400)).error.code, "INVITE_REQUIRED");
    }
    assert.equal((await call(path, { ...body, invite_code:"UNKNOWN" }, {}, 404)).error.code, "INVITE_INVALID");
    assert.equal((await call(path, body, { BLASTO_INVITE_CODES:"" }, 503)).error.code, "INVITE_SERVICE_UNAVAILABLE");
    error = null;
    assert.equal((await call(path, body, inviteEnv, 503)).error.code, "INVITE_SERVICE_UNAVAILABLE");
    for ([error, status] of [["INVITE_INVALID",404], ["INVITE_EXPIRED",410], ["INVITE_REVOKED",410],
      ["INVITE_EXHAUSTED",410], ["RATE_LIMITED",429]]) {
      assert.equal((await call(path, body, inviteEnv, status)).error.code, error);
    }
  }
});

test("mock Checkout validates and redeems once before returning success", async t => {
  const calls = mock(t, () => ({ ok:true, data:{ valid:true } }));
  const result = await call("signup/checkout", { ...account, interval:"monthly" }, inviteEnv);
  assert.equal(result.mode, "mock");
  assert.deepEqual(calls.map(request => request.url), [
    "https://invites.test/api/v1/invites/validate",
    "https://invites.test/api/v1/invites/redeem",
  ]);
  assert.deepEqual(JSON.parse(calls[1].body), { code:"CI-TEST", email:account.email, product:"website" });
});

test("trial redeems directly and Checkout redeems only once on fulfillment", async t => {
  const calls = mock(t, url => {
    if (url.endsWith("/checkout/sessions")) return { id:"cs_example", url:"https://checkout.stripe.com/test" };
    return url.endsWith("/licenses") ? license : { ok:true, data:{ valid:true } };
  });
  const body = { ...account, invite_code:undefined, inviteCode:" ci-test ", email:"invite@example.org", interval:"monthly" };
  await call("signup/trial", body, inviteEnv, 201);
  await call("signup/checkout", body, { ...stripe, ...inviteEnv });
  const env = { ...stripe, ...admin, ...inviteEnv };
  const subscription = "sub_invited";
  await webhook("customer.subscription.created", { id:subscription, metadata:{ invite_required:"true" } }, "evt_invited", env);
  const session = { subscription, metadata:{ invite_code:"CI-TEST", email:body.email, workspace_name:"Studio", selection:"pulse" } };
  await webhook("checkout.session.completed", session, "evt_paid", env);
  await webhook("checkout.session.completed", session, "evt_again", env);
  assert.equal(calls.length, 5);
  for (const request of [calls[0], calls[3]]) {
    assert.equal(request.url, "https://invites.test/api/v1/invites/redeem");
    assert.equal(request.redirect, "manual");
    assert.equal(request.headers["X-Blasto-Service-Secret"], inviteEnv.BLASTO_INVITE_SERVICE_SECRET);
    assert.deepEqual(JSON.parse(request.body), { code:"CI-TEST", email:body.email, product:"website" });
  }
  assert.equal(calls[1].url, "https://invites.test/api/v1/invites/validate");
  assert.deepEqual(JSON.parse(calls[1].body), { code:"CI-TEST" });
  assert.equal(calls[1].headers["X-Blasto-Service-Secret"], undefined);
});

test("failed redemption after delayed payment logs once and blocks provisioning", async t => {
  const log = t.mock.method(console, "error", () => {});
  const calls = mock(t, url => url.endsWith("/licenses") ? license : { ok:false });
  const env = { ...stripe, ...admin, ...inviteEnv };
  const session = { subscription:"sub_delayed", payment_status:"unpaid",
    metadata:{ invite_code:"CI-TEST", email:account.email, workspace_name:"Studio", selection:"pulse" } };
  await webhook("checkout.session.completed", session, "evt_unpaid", env);
  assert.equal(calls.length, 0);
  session.payment_status = "paid";
  await webhook("checkout.session.async_payment_succeeded", session, "evt_delayed", env, 503);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith("/redeem"));
  assert.equal(log.mock.callCount(), 1);
  assert.equal(seen.has("evt_delayed"), false);
});

function checkoutFixture() {
  const records = new Map();
  const env = { ...stripe, ...admin, ...inviteEnv, BILLING_KV:{
    get: key => records.get(key), put: (key, value) => records.set(key, value),
  } };
  const session = { subscription:"sub_" + randomUUID(), payment_status:"paid",
    metadata:{ invite_required:"true", invite_code:account.invite_code, email:account.email,
      workspace_name:"Studio", selection:"pulse" } };
  return { records, env, session };
}

for (const type of ["checkout.session.completed", "checkout.session.async_payment_succeeded"]) {
  for (const [code, status] of [["INVITE_EXHAUSTED", 410], ["INVITE_REVOKED", 410],
    ["INVITE_SERVICE_UNAVAILABLE", 503], ["INVITE_REQUIRED", 400]]) {
    test(type + " blocks provisioning on " + code, async t => {
      const { records, env, session } = checkoutFixture();
      const missing = code === "INVITE_REQUIRED";
      if (missing) delete session.metadata.invite_code;
      const log = t.mock.method(console, "error", () => {});
      const fetchMock = t.mock.method(globalThis, "fetch", async (url, options) =>
        isSiteverify(url) ? Response.json(siteverify(options)) : Response.json({ ok:false, error:{ code } }, { status }));
      const id = randomUUID();
      assert.equal((await webhook(type, session, id, env, status)).error.code, code);
      assert.deepEqual(fetchMock.mock.calls.map(c => c.arguments[0]),
        missing ? [] : ["https://invites.test/api/v1/invites/redeem"]);
      assert.equal(records.size, 0);
      assert.equal(seen.has(id), false);
      assert.deepEqual(log.mock.calls[0].arguments.slice(1), [session.subscription, code]);
    });
  }
}

test("provisioning retry reuses successful Checkout redemption", async t => {
  const { records, env, session } = checkoutFixture();
  let attempts = 0;
  const calls = mock(t, url => {
    if (url.endsWith("/redeem")) return { ok:true };
    if (++attempts === 1) throw Error();
    return license;
  });
  const id = randomUUID();
  await webhook("checkout.session.completed", session, id, env, 502);
  assert.equal(records.get("invite-redeemed:" + session.subscription), "1");
  assert.equal(records.has("subscription:" + session.subscription), false);
  assert.equal((await webhook("checkout.session.completed", session, id, env)).action, "provision");
  assert.equal(records.get("subscription:" + session.subscription), "lic_1");
  assert.deepEqual(calls.map(c => c.url.split("/").pop()), ["redeem", "licenses", "licenses"]);
});

test("public billing posts require a valid Turnstile token", async t => {
  const body = { ...account, interval: "monthly", email: "turnstile@example.org" };
  for (const path of ["signup/trial", "signup/checkout", "billing/portal"]) {
    const payload = path === "billing/portal" ? { email: account.email } : body;
    assert.equal((await call(path, { ...payload, "cf-turnstile-response": "" }, {}, 400)).error.code, "TURNSTILE_REQUIRED");
    assert.equal((await call(path, { ...payload, "cf-turnstile-response": "bad" }, {}, 403)).error.code, "TURNSTILE_FAILED");
    assert.equal((await call(path, { ...payload, "cf-turnstile-response": "ok:waitlist" }, {}, 403)).error.code, "TURNSTILE_FAILED");
    assert.equal((await call(path, { ...payload, "cf-turnstile-response": "ok:" + (tokens[path].slice(3)) + ":evil.test" }, {}, 403)).error.code, "TURNSTILE_FAILED");
    assert.equal((await call(path, payload, { TURNSTILE_SECRET_KEY: "" }, 503)).error.code, "TURNSTILE_UNAVAILABLE");
    assert.equal((await call(path, payload, { TURNSTILE_SITE_KEY: "" }, 503)).error.code, "TURNSTILE_UNAVAILABLE");
  }
  const calls = mock(t, () => ({ ok: true, data: { valid: true } }));
  await call("signup/trial", { ...body, email: "ok-turnstile@example.org" }, {}, 201);
  assert.equal(calls.some(call => String(call.url).includes("/turnstile/")), false);
});

test("Retry-After from the invite service reaches the visitor only for a rate limit", async t => {
  let code, status;
  t.mock.method(globalThis, "fetch", async (url, options) => isSiteverify(url) ? Response.json(siteverify(options))
    : Response.json({ ok:false, error:code }, { status, headers:{ "Retry-After":"30" } }));
  for ([code, status] of [["RATE_LIMITED", 429], ["INVITE_EXPIRED", 410]]) {
    const response = await handleBillingApi(new Request("https://blasto.dev/api/signup/trial", { method:"POST",
      body:JSON.stringify({ ...account, email:"retry@example.org", turnstile:"ok:trial" }) }), { ...turnstile, ...inviteEnv, IDENTITY_PEPPER: "ci-pepper" });
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Retry-After"), code === "RATE_LIMITED" ? "30" : null);
  }
});

test("portal login fills in the email and Stripe lookups are limited and encoded", async t => {
  const calls = mock(t, url => url.includes("customers?") ? { data:[{ id:"cus_a" }, { id:"cus_b" }] } : {});
  const env = { ...stripe, BLASTO_PORTAL_API_KEY:randomUUID(), STRIPE_PORTAL_LOGIN_URL:"https://billing.stripe.com/p/login/example" };
  const login = await call("billing/portal", { email:"ana+test@example.org" }, env);
  assert.equal(login.portal_url, "https://billing.stripe.com/p/login/example?prefilled_email=ana%2Btest%40example.org");
  const result = await call("billing/portal", { email:"ana+test@example.org" }, env, 409, { Authorization:"Bearer " + env.BLASTO_PORTAL_API_KEY });
  assert.equal(result.error.code, "ambiguous_customer");
  assert.deepEqual(calls.map(c => [c.url, c.method]), [["https://api.stripe.com/v1/customers?limit=2&email=ana%2Btest%40example.org", undefined]]);
  assert.ok(calls[0].headers["Stripe-Version"]);
});

test("a license named in a subscription is stored and used", async t => {
  const { records, env } = checkoutFixture();
  const calls = mock(t, () => license);
  await webhook("customer.subscription.updated", { id:"sub_meta", status:"active", metadata:{ license_id:"lic/meta" } }, randomUUID(), env);
  assert.equal(records.get("subscription:sub_meta"), "lic/meta");
  assert.ok(calls[0].url.endsWith("/api/admin/licenses/lic%2Fmeta/status"));
});

test("Blasto bridge rejects unknown operations instead of returning an empty success", async () => {
  const { invoke } = await import("./blasto/blasto-runtime.mjs");
  assert.throws(() => invoke("unknown"), /Unknown Blasto operation: unknown/);
  assert.throws(() => invoke("Signup", "{}"), /Unknown Blasto operation/);
  assert.equal(invoke("signup", JSON.stringify({ invite: true, address: { value: "a@x.y", size: 5 }, name: 4, company: 4 })), "ok");
  assert.equal(invoke("checkout", JSON.stringify({ interval: "monthly", trial: "no", supported: false })), "ok");
  assert.equal(invoke("signup", JSON.stringify({ invite: false, address: { value: "", size: 0 }, name: 0, company: 0 })), "INVITE_REQUIRED");
  assert.equal(invoke("location", JSON.stringify({ lang: "en", same: false, target: "/" })), "");
  assert.equal(invoke("signup", JSON.stringify({ invite: true, address: { value: "a@x.y", size: 5 }, name: 4, company: 4 })), "ok");
});

test("paid invoices renew linked licenses through the service period only", async t => {
  const env = { ...stripe, ...admin, BILLING_KV: {
    get: key => key === "subscription:sub_renew" ? "lic_renew" : null, put: async () => {},
  } };
  const calls = mock(t, () => ({ ok:true }));
  const end = Math.floor(Date.now()/1000) + 86400 * 31;
  const invoice = { parent:{ subscription_details:{ subscription:{ id:"sub_renew" } } },
    period_end:end-86400, lines:{ data:[{ parent:{ type:"invoice_item_details" }, period:{ end:end+3600 } }, { period:{ end } }] } };
  await webhook("invoice.payment_succeeded", invoice, "evt_renew", env);
  assert.equal((await webhook("invoice.payment_succeeded", invoice, "evt_renew", env)).duplicate, true);
  // This store only supplies the link, so the isolate must remember the renewal.
  assert.equal((await webhook("invoice.paid", { subscription:"sub_renew", period_end:end-86400 }, randomUUID(), env)).action, "active");
  assert.deepEqual(JSON.parse(calls[0].body), { status:"active", expires_at:new Date(end*1000).toISOString() });
  assert.ok(calls[0].url.endsWith("/licenses/lic_renew/status"));
  await webhook("invoice.paid", { subscription:"sub_unknown", metadata:{ license_id:"unlinked" }, period_end:end }, randomUUID(), env, 503);
  await webhook("invoice.paid", { subscription:"sub_renew", period_end:1 }, randomUUID(), env);
  await webhook("invoice.paid", { period_end:end }, randomUUID(), env);
  assert.equal(calls.length, 2);
  assert.deepEqual(JSON.parse(calls[1].body), { status:"active" });
});

test("only the failed invoice or a later paid period can lift suspension across restarts", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_failed");
  let unavailable = false;
  const calls = mock(t, () => {
    if (unavailable) throw new Error("Admin unavailable");
    return { ok:true };
  });
  const end = Math.floor(Date.now() / 1000) + 31 * 86400;
  const a = { id:"in_A", subscription, period_end:end };
  const b = { id:"in_B", subscription, period_end:end, lines:{ data:[{ period:{ end:end + 86400 } }] } };
  const key = "suspended:" + subscription;
  await webhook("invoice.paid", a, randomUUID(), env);
  await webhook("invoice.payment_failed", b, randomUUID(), env);
  assert.deepEqual(JSON.parse(records.get(key)), { id:b.id, end:end + 86400 });
  assert.equal((await webhook("invoice.payment_succeeded", a, randomUUID(), env)).action, "ignored");

  const { handleBillingApi: restarted } = await import("./billing-api.mjs?failed");
  const pay = (invoice, id = randomUUID(), status = 200) =>
    signedWebhook(restarted, "invoice.paid", invoice, id, env, status);
  assert.equal((await pay(a)).action, "ignored");
  assert.equal((await pay({ ...b, id:"in_other" })).action, "ignored");
  assert.deepEqual(calls.map(c => JSON.parse(c.body).status), ["active", "suspended_unpaid"]);

  unavailable = true;
  const retry = randomUUID();
  await pay(b, retry, 502);
  assert.equal((await pay(a)).action, "ignored");
  unavailable = false;
  assert.equal((await pay(b, retry)).action, "active");
  assert.equal(records.get(key), "");
  assert.deepEqual(JSON.parse(calls.at(-1).body), {
    status:"active", expires_at:new Date((end + 86400) * 1000).toISOString(),
  });

  await webhook("invoice.payment_failed", b, randomUUID(), env);
  assert.equal((await pay({ ...a, id:"in_C", period_end:end + 172800 })).action, "active");
  assert.equal(records.get(key), "");
  assert.equal((await webhook("invoice.payment_succeeded", a, randomUUID(), env)).action, "active");
  assert.deepEqual(JSON.parse(calls.at(-1).body), { status:"active" });
});

test("an older failure and its payment cannot clear a newer failure across restarts", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_outstanding");
  const calls = mock(t, () => ({ ok:true }));
  const end = Math.floor(Date.now() / 1000) + 31 * 86400;
  const a = { id:"in_A", subscription, period_end:end };
  const b = { id:"in_B", subscription, period_end:end + 86400 };
  await webhook("invoice.payment_failed", b, randomUUID(), env);
  await webhook("invoice.payment_failed", a, randomUUID(), env);

  const { handleBillingApi: restarted } = await import("./billing-api.mjs?outstanding");
  assert.equal((await signedWebhook(restarted, "invoice.paid", a, randomUUID(), env)).action, "ignored");
  assert.deepEqual(calls.map(c => JSON.parse(c.body).status), ["suspended_unpaid", "suspended_unpaid"]);
  assert.deepEqual(JSON.parse(records.get("suspended:" + subscription)), { id:b.id, end:b.period_end });
  assert.equal((await webhook("invoice.paid", b, randomUUID(), env)).action, "active");
});

test("equal-period failures each require payment across restarts", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_equal");
  const calls = mock(t, () => ({ ok:true }));
  const period_end = Math.floor(Date.now() / 1000) + 31 * 86400;
  const a = { id:"in_A", subscription, period_end };
  const b = { id:"in_B", subscription, period_end };
  await webhook("invoice.payment_failed", a, randomUUID(), env);
  await webhook("customer.subscription.updated", { id:subscription, status:"past_due",
    latest_invoice:b.id, current_period_end:period_end }, randomUUID(), env);
  assert.equal((await webhook("invoice.paid", b, randomUUID(), env)).action, "ignored");
  const { handleBillingApi: restarted } = await import("./billing-api.mjs?equal");
  assert.equal((await signedWebhook(restarted, "invoice.payment_succeeded", a, randomUUID(), env)).action, "active");
  assert.deepEqual(calls.map(c => JSON.parse(c.body).status), ["suspended_unpaid", "suspended", "active"]);
});

test("subscription suspensions block delayed payments in memory", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_past_due");
  env.BILLING_KV.put = () => {};
  const calls = mock(t, () => ({ ok:true }));
  const period_end = Math.floor(Date.now() / 1000) + 31 * 86400;
  const invoice = { subscription, id:"in_old", period_end };
  for (const status of ["past_due", "unpaid"]) {
    await webhook("customer.subscription.updated", { id:subscription, status,
      latest_invoice:{ id:"in_due" }, items:{ data:[{ current_period_end:period_end }] } }, randomUUID(), env);
    assert.equal((await webhook("invoice.paid", invoice, randomUUID(), env)).action, "ignored");
    assert.equal((await webhook("invoice.paid", { ...invoice, id:"in_due" }, randomUUID(), env)).action, "active");
  }
  await webhook("customer.subscription.updated", { id:subscription, status:"paused",
    latest_invoice:invoice.id, current_period_end:period_end }, randomUUID(), env);
  assert.equal((await webhook("invoice.paid", invoice, randomUUID(), env)).action, "ignored");
  await webhook("customer.subscription.updated", { id:subscription, status:"active" }, randomUUID(), env);
  assert.equal(calls.length, 6);
});

test("payment recovery restores active status for the same service period", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_recovery");
  const calls = mock(t, () => ({ ok:true }));
  const period_end = Math.floor(Date.now() / 1000) + 31 * 86400;
  const expiry = new Date(period_end * 1000).toISOString();
  const invoice = { id:"in_recovery", subscription, period_end };

  await webhook("invoice.paid", invoice, randomUUID(), env);
  await webhook("invoice.payment_failed", invoice, randomUUID(), env);
  assert.equal((await webhook("invoice.payment_succeeded", invoice, randomUUID(), env)).action, "active");
  assert.deepEqual(calls.map(c => JSON.parse(c.body)), [
    { status:"active", expires_at:expiry }, { status:"suspended_unpaid" }, { status:"active" },
  ]);
  assert.equal(records.get("renewed-until:" + subscription), expiry);
});

test("paid renewals only advance the expiration, including after a Worker restart", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_annual");
  const calls = mock(t, () => ({ ok:true }));
  const now = Math.floor(Date.now() / 1000);
  const end = days => now + days * 86400;
  const pay = (handler, days) => signedWebhook(handler, "invoice.paid",
    { subscription, period_end:end(days) }, randomUUID(), env);

  assert.equal((await pay(handleBillingApi, 365)).action, "active");
  assert.equal((await pay(handleBillingApi, 10)).action, "active");
  const { handleBillingApi: restarted } = await import("./billing-api.mjs?restart");
  assert.equal((await pay(restarted, 10)).action, "active");
  assert.equal((await pay(restarted, 365)).action, "active");
  assert.equal((await pay(restarted, 730)).action, "active");
  assert.equal((await pay(handleBillingApi, 400)).action, "active");
  const expiry = days => new Date(end(days) * 1000).toISOString();
  assert.deepEqual(calls.map(c => JSON.parse(c.body)), [
    { status:"active", expires_at:expiry(365) },
    { status:"active" }, { status:"active" }, { status:"active" },
    { status:"active", expires_at:expiry(730) },
    { status:"active" },
  ]);
  assert.equal(records.get("renewed-until:" + subscription), expiry(730));
});

test("a failed Admin update leaves the paid renewal retryable", async t => {
  const { records, env, session: { subscription } } = checkoutFixture();
  records.set("subscription:" + subscription, "lic_retry");
  const invoice = { subscription, period_end:Math.floor(Date.now() / 1000) + 86400 };
  const id = randomUUID();
  let attempts = 0;
  const calls = mock(t, () => {
    if (++attempts === 1) throw new Error("Admin unavailable");
    return { ok:true };
  });
  await webhook("invoice.paid", invoice, id, env, 502);
  assert.equal((await webhook("invoice.paid", invoice, id, env)).action, "active");
  assert.equal(calls.length, 2);
});

const commercial = { email:"contracts@example.org", name:"Ana", company:"Studio", plan:"pulse",
  products:["pulse"], seats:10, workers:2, billing_cycle:"annual", po_number:"PO-88" };
const server = { BLASTO_INVOICE_API_KEY:randomUUID() };
const bearer = { Authorization:"Bearer " + server.BLASTO_INVOICE_API_KEY };
test("annual invoices use signup gates and catalog pricing even in mock mode", async () => {
  const path = "signup/invoice";
  await call(path, undefined, {}, 405);
  await call(path, commercial, server, 400, { Authorization:"Bearer wrong" });
  await call(path, { ...commercial, invite_code:"bad" }, {}, 404);
  await call(path, { ...commercial, "cf-turnstile-response":"" }, server, 400);
  const body = { ...commercial, invite_code:"CI-TEST", net_terms:"net_45" };
  const invoice = await call(path, body);
  assert.equal(invoice.mode, "mock");
  assert.equal(invoice.amount_cents, 18240);
  assert.equal(invoice.days_until_due, 45);
  assert.equal(invoice.po_number, "PO-88");
  assert.deepEqual(await call(path, body), invoice);
  for (const fields of [{billing_cycle:"monthly"}, {days_until_due:20}, {net_terms:"net_90"},
    {net_terms:"net_60", days_until_due:30}, {products:["bots"]}, {workers:-1}, {seats:1.5}]) {
    await call(path, { ...commercial, email:randomUUID()+"@example.org", ...fields }, server, 400, bearer);
  }
  const trusted = { ...commercial, email:"trusted@example.org", "cf-turnstile-response":"" };
  assert.equal((await call(path, trusted, server, 200, bearer)).net_terms, "net_30");
  for (let i=0; i<7; i++) await call(path, trusted, server, 200, bearer);
  await call(path, trusted, server, 429, bearer);
});

test("Stripe annual subscriptions finalize and send the hosted invoice", async t => {
  const open = { id:"in_contract", status:"open", number:"C-1", amount_due:18240,
    currency:"usd", hosted_invoice_url:"https://invoice.stripe.com/example", due_date:1900000000 };
  const calls = mock(t, url => {
    if (url.endsWith("/customers")) return { id:"cus_contract" };
    if (url.endsWith("/products")) return { id:"prod_contract" };
    if (url.endsWith("/subscriptions")) return { id:"sub_contract", latest_invoice:{ id:open.id, status:"draft" } };
    return open;
  });
  const result = await call("signup/invoice", { ...commercial, email:"live@example.org", days_until_due:15 },
    { ...stripe, ...server }, 200, bearer);
  assert.deepEqual(calls.map(c=>new URL(c.url).pathname), ["/v1/customers", "/v1/products", "/v1/subscriptions",
    "/v1/invoices/in_contract/finalize", "/v1/invoices/in_contract/send"]);
  const form = calls[2].body;
  assert.equal(form.get("collection_method"), "send_invoice");
  assert.equal(form.get("items[0][price_data][recurring][interval]"), "year");
  assert.equal(form.get("metadata[po_number]"), "PO-88");
  assert.equal(form.get("metadata[workers]"), "2");
  assert.equal(form.get("days_until_due"), "15");
  assert.equal(result.net_terms, "net_15");
  assert.equal(result.invoice_id, open.id);
  assert.equal(result.due_at, new Date(open.due_date*1000).toISOString());
});

test("send_invoice waits for payment, persists tenant links and syncs each invoice state", async t => {
  const { env, records, session:{ subscription } } = checkoutFixture();
  const metadata = { payment_mode:"invoice", plan:"pulse", company:"Studio", name:"Ana", email:commercial.email,
    billing_cycle:"annual", po_number:"PO-88", net_terms:"net_60" };
  const now = Math.floor(Date.now()/1000);
  const invoice = { id:"in_first", parent:{ subscription_details:{ subscription, metadata } },
    hosted_invoice_url:"https://invoice.stripe.com/test", number:"A-1", currency:"usd", amount_due:18240,
    created:now, due_date:now+60*86400, period_end:now+365*86400 };
  let fail = true;
  const calls = mock(t, url => {
    if (url.endsWith("/licenses")) return license;
    if (url.endsWith("/sync-stripe") && fail) { fail = false; throw Error("offline"); }
    return { ok:true };
  });
  const sub = { id:subscription, status:"active", metadata };
  for (const kind of ["created","updated"]) await webhook("customer.subscription."+kind, sub, randomUUID(), env);
  await webhook("invoice.finalized", invoice, randomUUID(), env);
  assert.equal(calls.length, 0);
  const retry = randomUUID();
  await webhook("invoice.paid", invoice, retry, env, 502);
  assert.equal(records.get("subscription:"+subscription), "lic_1");
  assert.equal(JSON.parse(calls[0].body).expires_at, new Date(invoice.period_end*1000).toISOString());
  const { handleBillingApi: restarted } = await import("./billing-api.mjs?invoice-restart");
  await signedWebhook(restarted, "invoice.paid", invoice, retry, env);
  const later = { ...invoice, id:"in_later", period_end:invoice.period_end+365*86400 };
  for (const type of ["finalized","sent","payment_failed","marked_uncollectible","voided"]) {
    await webhook("invoice."+type, later, randomUUID(), env);
  }
  assert.equal((await webhook("invoice.paid", invoice, randomUUID(), env)).action, "ignored");
  await webhook("invoice.payment_succeeded", later, randomUUID(), env);
  assert.equal((await webhook("invoice.voided", invoice, randomUUID(), env)).action, "ignored");
  await webhook("customer.subscription.deleted", sub, randomUUID(), env);
  assert.equal((await webhook("invoice.paid", later, randomUUID(), env)).action, "ignored");
  assert.equal(calls.filter(c=>c.url.endsWith("/licenses")).length, 1);
  const reports = calls.filter(c=>c.url.endsWith("/api/admin/invoices/sync-stripe"));
  assert.equal(reports[0].headers.Authorization, "Bearer "+env.BLASTO_ADMIN_API_KEY);
  const bodies = reports.map(c=>JSON.parse(c.body));
  assert.deepEqual(bodies.map(b=>b.status), ["paid","paid","open","open","past_due","uncollectible","void","paid","paid","void","paid"]);
  assert.equal(bodies[2].tenant_id, "ws_1");
  assert.equal(bodies[2].po_number, "PO-88");
  assert.equal(bodies[2].days_until_due, 60);
  assert.deepEqual(calls.filter(c=>c.url.endsWith("/status")).map(c=>JSON.parse(c.body).status),
    ["active","suspended_unpaid","suspended_unpaid","suspended_unpaid","active","revoked"]);
});

test("a delayed success cannot clear a newer failure before first provisioning", async t => {
  const { env, records, session:{ subscription } } = checkoutFixture();
  const now = Math.floor(Date.now()/1000);
  const invoice = { id:"in_before", subscription, collection_method:"send_invoice", period_end:now+365*86400,
    subscription_details:{ metadata:{ ...commercial, payment_mode:"invoice", tenant_id:"ws_1" } } };
  const calls = mock(t, url => url.endsWith("/licenses") ? license : { ok:true });
  await signedWebhook(handleBillingApi, "invoice.marked_uncollectible", invoice, randomUUID(), env, 200, 0, false, now);
  assert.equal(records.get("failed-at:"+subscription), String(now));
  const { handleBillingApi: restarted } = await import("./billing-api.mjs?late-payment");
  const pay = created => signedWebhook(restarted, "invoice.payment_succeeded", invoice, randomUUID(), env, 200, 0, false, created);
  assert.equal((await pay(now-10)).action, "ignored");
  assert.equal(records.has("subscription:"+subscription), false);
  assert.equal((await pay(now+1)).action, "active");
  assert.equal(records.get("failed-at:"+subscription), "");
  assert.equal(records.get("subscription:"+subscription), "lic_1");
  assert.equal(calls.filter(c=>c.url.endsWith("/licenses")).length, 1);
});

const twilioEnv = {
  IDENTITY_PEPPER: "ci-pepper", BLASTO_INVITE_SERVICE_SECRET: "service-secret",
  BLASTO_ADMIN_URL: "https://admin.example.org", TWILIO_ACCOUNT_SID: "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  TWILIO_AUTH_TOKEN: "twilio-token", TWILIO_VERIFY_SERVICE_SID: "VAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
};
function hmac(value) {
  return createHmac("sha256", twilioEnv.IDENTITY_PEPPER).update(value).digest("hex");
}
async function phoneCall(path, body, env = {}, status = 200, headers = {}, cf) {
  const token = path.endsWith("/start") ? "ok:phone-start" : "ok:phone-check";
  const payload = body && typeof body === "object" ? { "cf-turnstile-response": token, ...body } : body;
  const req = new Request("https://blasto.dev/api/" + path, {
    method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": headers.ip || "203.0.113.10", ...headers },
    body: JSON.stringify(payload),
  });
  if (cf) req.cf = cf;
  const response = await handleBillingApi(req, { ...turnstile, ...twilioEnv, ...env });
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  assert.equal(data.api_version, "2026-12-01");
  return data;
}
function twilioMock(t, lookupType = "mobile", verifyStatus = "pending") {
  return mock(t, url => {
    if (url.includes("lookups.twilio.com")) return { valid: true, line_type_intelligence: { type: lookupType } };
    if (url.includes("/VerificationCheck")) return { status: verifyStatus };
    if (url.includes("/Verifications")) return { status: "pending" };
    if (url.includes("/api/v1/free-premium/grant")) return { ok: true };
    return {};
  });
}

test("phone start allows only mobile numbers and sends a text code", async t => {
  const calls = twilioMock(t);
  const data = await phoneCall("signup/free-premium/phone/start", { phone: "+15551234567" });
  assert.equal(data.ok, true);
  assert.equal(data.status, "pending");
  assert.equal(calls.some(c => c.url.includes("Fields=line_type_intelligence")), true);
  assert.equal(calls.some(c => String(c.body).includes("Channel=sms")), true);
});
test("phone start rejects VoIP, landline, toll-free and unknown line types", async t => {
  for (const type of ["nonFixedVoip", "fixedVoip", "landline", "tollFree", "unknown"]) {
    twilioMock(t, type);
    const data = await phoneCall("signup/free-premium/phone/start", { phone: "+1555765" + String(type.length).padStart(4, "0") }, {}, 400);
    assert.equal(data.error.code, "phone_not_mobile");
    assert.match(data.error.message, /standard mobile number/);
  }
});
test("phone start enforces hourly send limits and Turnstile", async t => {
  twilioMock(t);
  const phone = "+15559870001";
  const ip = "203.0.113.21";
  for (let i = 0; i < 3; i++) await phoneCall("signup/free-premium/phone/start", { phone }, {}, 200, { ip });
  const limited = await phoneCall("signup/free-premium/phone/start", { phone }, {}, 429, { ip });
  assert.equal(limited.error.code, "phone_rate_limited");
  await phoneCall("signup/free-premium/phone/start", { phone: "+15559870002", "cf-turnstile-response": "" }, {}, 400, { ip: "203.0.113.22" });
  const missing = await phoneCall("signup/free-premium/phone/start", { phone: "+15559870003" }, { TWILIO_AUTH_TOKEN: "" }, 503, { ip: "203.0.113.23" });
  assert.equal(missing.error.code, "identity_unavailable");
  assert.equal(missing.locale, "en");
  const spanish = await phoneCall("signup/free-premium/phone/start", { phone: "+15559870004" }, {}, 200, { ip: "203.0.113.24", "Accept-Language": "es-MX" });
  assert.equal(spanish.locale, "es");
  const asked = await phoneCall("signup/free-premium/phone/start", { phone: "+15559870005", locale: "es" }, {}, 200, { ip: "203.0.113.25", "Accept-Language": "en" });
  assert.equal(asked.locale, "es");
});
test("phone start allows ten starts per IP each hour", async t => {
  twilioMock(t);
  const ip = "203.0.113.30";
  for (let i = 0; i < 10; i++) {
    await phoneCall("signup/free-premium/phone/start", { phone: "+1555700" + String(1000 + i) }, {}, 200, { ip });
  }
  const limited = await phoneCall("signup/free-premium/phone/start", { phone: "+15557002000" }, {}, 429, { ip });
  assert.equal(limited.error.code, "phone_rate_limited");
});
test("phone check grants Blasto Free with hashed identity and request metadata", async t => {
  const calls = twilioMock(t, "mobile", "approved");
  const cf = { asn: 13335, asOrganization: "Cloudflare", country: "US" };
  const data = await phoneCall("signup/free-premium/phone/check", {
    phone: "+15551230000", code: "123456", email: "Pat.Lee+free@googlemail.com", name: "Pat Lee", company: "Studio", locale: "es",
  }, {}, 200, { ip: "203.0.113.40" }, cf);
  assert.equal(data.ok, true);
  assert.equal(data.locale, "es");
  const grant = calls.find(c => c.url.endsWith("/api/v1/free-premium/grant"));
  assert.equal(grant.headers["X-Blasto-Service-Secret"], twilioEnv.BLASTO_INVITE_SERVICE_SECRET);
  assert.deepEqual(JSON.parse(grant.body), {
    canonical_email_hash: hmac("patlee@gmail.com"), phone_hash: hmac("+15551230000"), ip_hash: hmac("203.0.113.40"),
    asn: "13335", as_organization: "Cloudflare", country: "US", email: "pat.lee+free@googlemail.com",
    name: "Pat Lee", company: "Studio", locale: "es", source: "website",
  });
});
test("phone check reports a wrong code and a failed Admin grant", async t => {
  twilioMock(t, "mobile", "pending");
  const bad = await phoneCall("signup/free-premium/phone/check", {
    phone: "+15551230001", code: "000000", email: "pat@example.org",
  }, {}, 400, { ip: "203.0.113.41" });
  assert.equal(bad.error.code, "invalid_code");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    url = String(url);
    if (isSiteverify(url)) return Response.json(siteverify(options));
    if (url.includes("/VerificationCheck")) {
      return Response.json({ code: 20404, message: "VerificationCheck was not found", status: 404 }, { status: 404 });
    }
    return Response.json({});
  });
  const expired = await phoneCall("signup/free-premium/phone/check", {
    phone: "+15551230003", code: "123456", email: "pat@example.org",
  }, {}, 400, { ip: "203.0.113.43" });
  assert.equal(expired.error.code, "invalid_code");
  assert.match(expired.error.message, /code from the text message/);
  mock(t, url => {
    if (url.includes("lookups.twilio.com")) return { valid: true, line_type_intelligence: { type: "mobile" } };
    if (url.includes("/VerificationCheck")) return { status: "approved" };
    if (url.includes("/api/v1/free-premium/grant")) throw new Error("offline");
    return {};
  });
  const failed = await phoneCall("signup/free-premium/phone/check", {
    phone: "+15551230002", code: "123456", email: "pat@example.org",
  }, {}, 502, { ip: "203.0.113.42" });
  assert.equal(failed.error.code, "upstream_error");
});

const managedEnv = { ...admin, ...stripe, BLASTO_CLOUD_ENABLED: "true", BLASTO_CLOUD_SERVICE_SECRET: randomUUID(),
  STRIPE_CLOUD_BASE_PRODUCT: "prod_base", STRIPE_CLOUD_USER_PRODUCT: "prod_user" };
const managedOrder = { ...account, hosting: "cloud", slug: "Studio", seats: 5, selection: "vibe", total_cents: 24300 };
function cloudService(t, catalog, stripeRequest) {
  const id = randomUUID();
  let stage = "reserved";
  const price = { interval: "trial", selection: "vibe", seats: 5, total_cents: 24300, software_cents: 17400,
    hosting: { total_cents: 6900, base_cents: 1900, user_cents: 1000, users: 5 }, trial_days: 14 };
  const calls = mock(t, (url, init) => {
    if (url.endsWith("/api/billing/catalog")) return { ...catalog, managed_cloud: true, cloud_checkout: true };
    if (url.endsWith("/api/admin/invoices/sync-stripe")) {
      assert.equal(JSON.parse(init.body).tenant_id, id);
      return { ok: true };
    }
    if (url.startsWith(admin.BLASTO_ADMIN_URL + "/api/v1/invites/"))
      return { ok: true, data: url.endsWith("/redeem") ? { redeemed: true } : { valid: true } };
    if (url.startsWith("https://api.stripe.com/")) return stripeRequest(url, init);
    assert.ok(url.startsWith(admin.BLASTO_ADMIN_URL + "/api/v1/cloud/"), url);
    assert.equal(init.headers["X-Blasto-Service-Secret"], managedEnv.BLASTO_CLOUD_SERVICE_SECRET);
    assert.equal(init.redirect, "manual");
    const body = JSON.parse(init.body);
    if (url.endsWith("/quote")) return { ok: true, price };
    if (url.endsWith("/reserve")) {
      assert.equal(body.slug, "studio");
      assert.match(body.owner_ref, /^[0-9a-f]{64}$/);
      assert.equal(body.seats, 5);
      price.interval = body.interval;
      if (body.upgrade_token === "a".repeat(64)) stage = "upgrade";
    } else {
      assert.equal(body.id, id);
      if (url.endsWith("/confirm")) stage = "queued";
    }
    return { ok: true, tenant_id: id, license: { id: "private-license" }, workspace: {
      id, host: "studio.core.blasto.dev", stage, available: stage === "active", price, cluster: "private-name" } };
  });
  return { id, price, calls, activate() { stage = "active"; } };
}

test("managed signup requires an enabled pilot, a single label, consent, a valid invite and a server quote", async t => {
  const service = cloudService(t, await call("billing/plans"));
  const order = { ...managedOrder, email: randomUUID() + "@example.org" };
  await call("signup/trial", order, {}, 503);
  await call("billing/cloud-quote?selection=vibe&interval=trial&seats=5", undefined, {}, 503);
  for (const patch of [{ slug: "other.example.org" }, { domain: "other.example.org" }, { seats: 1.5 }, { total_cents: 0 },
    { customDomain: "other.example.org" }, { cluster: "a" }, { slug: "-name" }, { trial_days: 60 }])
    await call("signup/trial", { ...order, ...patch, email: randomUUID() + "@example.org" }, managedEnv, 400);
  assert.equal(service.calls.length, 0);
  await call("signup/trial", { ...order, invite_code: "bad" }, managedEnv, 404);
  assert.ok(!service.calls.some(c => c.url.endsWith("/reserve")));
  assert.equal((await call("billing/plans", undefined, managedEnv)).managed_cloud, true);
  const params = "billing/cloud-quote?selection=vibe&interval=trial&seats=5";
  const { price } = await call(params, undefined, managedEnv);
  assert.equal(price.total_cents, 24300);
  assert.equal(price.hosting_cents, 6900);
  service.price.total_cents++;
  await call(params, undefined, managedEnv, 503);
  await call("signup/trial", order, managedEnv, 409);
  assert.ok(!service.calls.some(c => c.url.endsWith("/confirm")));
});

test("Cloud validation and redemption use only the server owner and reserved workspace at the same Admin", async t => {
  const { calls, id } = cloudService(t, await call("billing/plans"));
  const email = randomUUID() + "@example.org";
  const body = { ...managedOrder, email, owner_ref: "a".repeat(64), tenant_id: randomUUID() };
  const result = await call("signup/trial", body, { ...managedEnv, ...inviteEnv }, 201,
    { "X-Blasto-Cloud-Owner": body.owner_ref, "X-Blasto-Service-Secret": "browser" });
  const owner = JSON.parse(calls.find(c => c.url.endsWith("/reserve")).body).owner_ref;
  assert.notEqual(owner, body.owner_ref);
  assert.notEqual(id, body.tenant_id);
  const invites = calls.filter(c => c.url.includes("/invites/"));
  assert.deepEqual(invites.map(c => c.url), ["validate", "redeem"].map(path =>
    admin.BLASTO_ADMIN_URL + "/api/v1/invites/" + path));
  for (const request of invites) {
    assert.equal(request.headers["X-Blasto-Service-Secret"], inviteEnv.BLASTO_INVITE_SERVICE_SECRET);
    assert.equal(request.headers["X-Blasto-Cloud-Owner"], owner);
    assert.equal(request.redirect, "manual");
  }
  assert.deepEqual(invites.map(c => JSON.parse(c.body)), [
    { code: body.invite_code }, { code: body.invite_code, email, product: "website", tenant_id: id },
  ]);
  assert.equal(result.id, id);
  for (const value of [owner, inviteEnv.BLASTO_INVITE_SERVICE_SECRET, body.tenant_id])
    assert.ok(!JSON.stringify(result).includes(value));
});

test("trial returns a private progress receipt and shows the assigned URL only after verified activation", async t => {
  const service = cloudService(t, await call("billing/plans"));
  const result = await call("signup/trial", { ...managedOrder, email: randomUUID() + "@example.org" }, managedEnv, 201);
  assert.equal(result.mode, "cloud");
  assert.equal(result.trial.id, service.id);
  assert.equal(result.ready, false);
  assert.equal(result.url, undefined);
  assert.equal(result.onboarding, undefined);
  assert.doesNotMatch(JSON.stringify(result), /private-name|private-license|@example|owner_ref/);
  const proof = { id: result.id, receipt: result.receipt };
  await call("signup/cloud-status", { ...proof, id: randomUUID() }, managedEnv, 404);
  await call("signup/cloud-status", { ...proof, receipt: "" }, managedEnv, 404);
  service.activate();
  const ready = await call("signup/cloud-status", proof, { ...managedEnv, BLASTO_CLOUD_ENABLED: "false" });
  assert.equal(ready.url, "https://studio.core.blasto.dev");
  assert.equal(ready.ready, true);
});

test("Cloud Checkout separates software, one workspace and paid users, honors retries and never grants unpaid access", async t => {
  const service = cloudService(t, await call("billing/plans"), () => ({ id: "cs_test_account", url: "https://checkout.stripe.com/session" }));
  const order = { ...managedOrder, email: randomUUID() + "@example.org", interval: "monthly" };
  await call("signup/checkout", order, { ...managedEnv, STRIPE_SECRET_KEY: "" }, 503);
  const result = await call("signup/checkout", order, managedEnv);
  assert.equal(result.amount_cents, 24300);
  await call("signup/checkout", order, managedEnv);
  const sessions = service.calls.filter(c => c.url.endsWith("/checkout/sessions"));
  assert.equal(sessions.length, 2);
  assert.ok(sessions[0].headers["Idempotency-Key"]);
  assert.equal(sessions[0].headers["Idempotency-Key"], sessions[1].headers["Idempotency-Key"]);
  const f = sessions[0].body;
  assert.match(f.get("integration_identifier"), /^blasto_web_[a-z]{8}$/);
  assert.equal(f.get("integration_identifier"), sessions[1].body.get("integration_identifier"));
  for (const [i, cents, quantity] of [[0, "17400", "1"], [1, "1900", "1"], [2, "1000", "5"]]) {
    const prefix = "line_items[" + i + "]";
    assert.equal(f.get(prefix + "[price_data][unit_amount]"), cents);
    assert.equal(f.get(prefix + "[quantity]"), quantity);
  }
  assert.equal(f.has("allow_promotion_codes"), false);
  assert.equal(f.get("subscription_data[metadata][cloud_id]"), service.id);
  for (const [index, name] of ["software", "workspace", "user"].entries())
    assert.equal(f.get("line_items[" + index + "][price_data][product_data][metadata][blasto_item]"), name);
  const metadata = Object.fromEntries([...f].filter(([k]) => k.startsWith("metadata[")).map(([k, v]) => [k.slice(9, -1), v]));
  const paid = { metadata, customer_email: order.email, subscription: "sub_cloud", payment_status: "paid", amount_total: 24300, currency: "usd" };
  const event = (object, status = 200) => signedWebhook(handleBillingApi, "checkout.session.completed", object, randomUUID(),
    managedEnv, status, 0, false, Math.floor(Date.now()/1000));
  await event({ ...paid, payment_status: "unpaid" });
  await event({ ...paid, amount_total: 1 }, 409);
  assert.equal(service.calls.filter(c => c.url.endsWith("/confirm")).length, 0);
  await event(paid);
  const confirmed = service.calls.filter(c => c.url.endsWith("/confirm"));
  assert.equal(confirmed.length, 1);
  assert.equal(JSON.parse(confirmed[0].body).subscription, "sub_cloud");
});

test("converting a trial requires its owner proof and cannot bypass the two signup invite checks", async t => {
  const service = cloudService(t, await call("billing/plans"), () => ({ id: "cs_test_upgrade", url: "https://checkout.stripe.com/session" }));
  const order = { ...managedOrder, email: randomUUID() + "@example.org", interval: "monthly", upgrade_token: "a".repeat(64) };
  delete order.invite_code;
  assert.equal((await call("billing/plans", undefined, managedEnv)).cloud_checkout, true);
  assert.equal((await call("billing/plans", undefined, { ...managedEnv, STRIPE_WEBHOOK_SECRET: "" })).cloud_checkout, undefined);
  for (const path of ["signup/checkout", "signup/trial"]) await call(path, order, managedEnv, 409);
  for (const patch of [{ hosting: "on-premise" }, { invite_code: "CI-TEST" }, { upgrade_token: "bad" }, { upgrade_token: "" },
    { upgrade_token: "c".repeat(64) }]) await call("billing/cloud-upgrade", { ...order, ...patch }, managedEnv, 409);
  assert.ok(!service.calls.some(c => c.url.endsWith("/checkout/sessions")));
  const paid = await call("billing/cloud-upgrade", order, managedEnv);
  assert.equal(paid.amount_cents, 24300);
  const form = service.calls.find(c => c.url.endsWith("/checkout/sessions")).body;
  assert.equal(form.get("metadata[cloud_upgrade]"), "true");
  assert.equal(form.get("subscription_data[metadata][cloud_upgrade]"), "true");
  assert.equal(form.has("metadata[invite_code]"), false);
  assert.equal(form.toString().includes(order.upgrade_token), false);
  assert.ok(form.get("cancel_url").endsWith("&hosting=cloud&upgrade=1"));
  const metadata = Object.fromEntries([...form].filter(([k]) => k.startsWith("metadata[")).map(([k, v]) => [k.slice(9, -1), v]));
  const session = { metadata, customer_email: order.email, subscription: "sub_trial", payment_status: "paid", amount_total: 24300, currency: "usd" };
  await signedWebhook(handleBillingApi, "checkout.session.completed", session, randomUUID(), managedEnv, 200, 0, false, Math.floor(Date.now()/1000));
  assert.equal(service.calls.filter(c => c.url.endsWith("/confirm")).length, 1);
});

test("prorated invoices never extend or suspend access and paid credits must reconcile to the exact renewal", async t => {
  const service = cloudService(t, await call("billing/plans"));
  const metadata = { hosting: "cloud", cloud_id: service.id, cloud_total: "24300", cloud_owner: "a".repeat(64) };
  const now = Math.floor(Date.now() / 1000);
  const invoice = { id: "in_test", currency: "usd", subscription: "sub_credit", period_end: now + 30 * 86400, metadata,
    amount_paid: 22550, total: 24300, starting_balance: -1750, ending_balance: 0, amount_remaining: 0, status: "paid" };
  const event = (type, patch, status = 200) => signedWebhook(handleBillingApi, type, { ...invoice, ...patch },
    randomUUID(), managedEnv, status, 0, false, now);
  for (const kind of ["invoice.paid", "invoice.payment_failed"])
    await event(kind, { amount_paid: 1750, total: 1750, billing_reason: "subscription_update" });
  for (const patch of [{ status: "open" }, { amount_remaining: 99 }, { starting_balance: 0 }, { amount_paid: 1 },
    { total: 30000 }, { amount_paid: 24300, total: 25300 }]) await event("invoice.paid", patch, 409);
  assert.equal(service.calls.filter(c => c.url.endsWith("/billing")).length, 0);
  await event("invoice.paid", {});
  assert.equal(service.calls.filter(c => c.url.endsWith("/billing")).length, 1);
  assert.equal(service.calls.filter(c => c.url.endsWith("/sync-stripe")).length, 0);
});

test("Cloud invoicing preserves the annual seat count, net terms and the approved price", async t => {
  const due = Math.floor(Date.now()/1000) + 30*86400;
  const invoice = { id: "in_cloud", amount_due: 233280, status: "open", currency: "usd", due_date: due, hosted_invoice_url: "https://invoice.stripe.com/in_cloud" };
  const service = cloudService(t, await call("billing/plans"), url => {
    if (url.endsWith("/customers")) return { id: "cus_1" };
    if (url.endsWith("/products")) return { id: "prod_1" };
    if (url.endsWith("/subscriptions")) return { id: "sub_invoice", latest_invoice: invoice };
    return invoice;
  });
  Object.assign(service.price, { software_cents: 167040, total_cents: 233280,
    hosting: { total_cents: 66240, base_cents: 18240, user_cents: 9600, users: 5 } });
  const order = { ...managedOrder, email: randomUUID() + "@example.org", billing_cycle: "annual", total_cents: 233280 };
  const receipt = await call("signup/invoice", order, managedEnv);
  assert.equal(receipt.amount_cents, 233280);
  const hold = JSON.parse(service.calls.find(c => c.url.endsWith("/reserve")).body);
  assert.equal(hold.invoice_days, 30);
  const form = service.calls.find(c => c.url.endsWith("/subscriptions")).body;
  assert.equal(form.get("items[1][price_data][unit_amount]"), "18240");
  assert.equal(form.get("items[2][price_data][unit_amount]"), "9600");
  assert.equal(form.get("items[2][quantity]"), "5");
  assert.equal(form.get("metadata[cloud_id]"), service.id);
  assert.ok(!service.calls.some(c => c.url.endsWith("/confirm")));
});
