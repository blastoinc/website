import test from "node:test";
import assert from "node:assert/strict";
import { localizedPage } from "./i18n/site.mjs";
import { turnstileToken, verifyTurnstile } from "./turnstile.mjs";

const env = { TURNSTILE_SITE_KEY: "site-key", TURNSTILE_SECRET_KEY: "secret-key" };

function mock(t, result, status = 200) {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(options.method, "POST");
    const body = new URLSearchParams(options.body);
    assert.equal(body.get("secret"), env.TURNSTILE_SECRET_KEY);
    assert.equal(body.get("remoteip"), "192.0.2.8");
    if (result instanceof Error) throw result;
    return Response.json(result, { status });
  });
}

test("reads the Turnstile token from the form field", () => {
  assert.equal(turnstileToken({ "cf-turnstile-response": "abc" }), "abc");
  assert.equal(turnstileToken({ turnstile: "xyz" }), "xyz");
  assert.equal(turnstileToken({}), "");
});

test("injects the public site key into widgets", () => {
  const html = '<div class="cf-turnstile" data-sitekey="" data-action="waitlist"></div>';
  assert.equal(localizedPage(html, "/", "en", "", "site-key"),
    '<div class="cf-turnstile" data-sitekey="site-key" data-action="waitlist"></div>');
  assert.equal(localizedPage(html, "/", "en", "", ""), html);
});

test("accepts a valid token for the expected action and hostname", async t => {
  mock(t, { success: true, action: "signup", hostname: "blasto.dev" });
  assert.deepEqual(await verifyTurnstile("ok", env, "192.0.2.8", "signup"), { ok: true });
  assert.deepEqual(await verifyTurnstile("ok", env, "192.0.2.8", ["signup", "trial"]), { ok: true });
});

test("rejects missing, invalid, wrong action and wrong hostname tokens", async t => {
  assert.deepEqual(await verifyTurnstile("", env, "192.0.2.8", "signup"),
    { ok: false, status: 400, error: "TURNSTILE_REQUIRED" });
  mock(t, { success: false });
  assert.deepEqual(await verifyTurnstile("bad", env, "192.0.2.8", "signup"),
    { ok: false, status: 403, error: "TURNSTILE_FAILED" });
  mock(t, { success: true, action: "waitlist", hostname: "blasto.dev" });
  assert.equal((await verifyTurnstile("ok", env, "192.0.2.8", "signup")).status, 403);
  mock(t, { success: true, action: "signup", hostname: "evil.test" });
  assert.equal((await verifyTurnstile("ok", env, "192.0.2.8", "signup")).status, 403);
  mock(t, new Error("offline"));
  assert.equal((await verifyTurnstile("ok", env, "192.0.2.8", "signup")).status, 403);
});

test("fails closed when the site key or secret is missing", async () => {
  assert.deepEqual(await verifyTurnstile("ok", { TURNSTILE_SITE_KEY: "site-key" }, "192.0.2.8", "signup"),
    { ok: false, status: 503, error: "TURNSTILE_UNAVAILABLE" });
  assert.deepEqual(await verifyTurnstile("ok", { TURNSTILE_SECRET_KEY: "secret-key" }, "192.0.2.8", "signup"),
    { ok: false, status: 503, error: "TURNSTILE_UNAVAILABLE" });
});
