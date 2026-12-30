// Test the actual Blasto module offline. Only the static Wasm import and
// Cloudflare's request metadata and asset binding need stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { execFileSync } from "node:child_process";
import { root, compiler } from "./paths.mjs";
import { checkSiteSpec } from "./spec/check.mjs";

const wasm = new URL("./generated/greeting/program.wasm", import.meta.url).href;
const hooks = registerHooks({
  load(url, context, next) {
    if (url !== wasm) return next(url, context);
    return {
      format: "module", shortCircuit: true,
      source: `import { readFileSync } from "node:fs";
        export default new WebAssembly.Module(readFileSync(new URL(import.meta.url)));`,
    };
  },
});
const { default: edge } = await import("./edge.mjs");
const { default: blasto } = await import("./generated/greeting/worker.mjs");
hooks.deregister();

const url = "https://example.test/api/greeting";
const greeting = hour => hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
for (let hour = 0; hour < 24; hour++) {
  const response = await blasto.fetch(new Request(url + "?hour=" + hour));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { greeting: greeting(hour) });
}
for (const suffix of ["", "?hour=24", "?hour=-1", "?hour=1&hour=2"]) {
  assert.equal((await blasto.fetch(new Request(url + suffix))).status, 400);
}

// Only the Worker can provide the hour. A visitor cannot override the clock
// or make arbitrary request metadata appear in the response.
async function check(request, status) {
  const response = await edge.fetch(request, {});
  assert.equal(response.status, status);
  assert.match(response.headers.get("cache-control"), /\bno-store\b/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("set-cookie"), null);
  if (status === 405) assert.equal(response.headers.get("allow"), "GET");
  return response;
}

for (const [colo, expected] of [["IAD", "IAD"], ["ABCX", null], ["x7!", null], [undefined, null]]) {
  const request = new Request(url, { headers: { cookie: "example=private", "cf-ray": "sample-SFO" } });
  if (colo) request.cf = { colo, city: "Private" };
  const before = Date.now();
  const response = await check(request, 200);
  assert.match(response.headers.get("content-type"), /^application\/json/);
  const body = await response.json();
  const date = new Date(body.utc);
  assert.ok(before <= date.getTime() && date.getTime() <= Date.now());
  assert.deepEqual(body, { greeting: greeting(date.getUTCHours()), utc: date.toISOString(), colo: expected });
}
// Fixed request IDs are part of the site contract. Never fetch a URL from a spec.
const greetingRequests = [
  ["visit", 1, new Request(url), 200],
  ["override", 2, new Request(url + "?hour=12"), 400],
  ["post", 3, new Request(url, { method: "POST", body: "input" }), 405],
  ["head", 4, new Request(url, { method: "HEAD" }), 405],
];
const statuses = [];
for (const [id, request, input, status] of greetingRequests) {
  const response = await check(input, status);
  statuses.push({ id, inputs: { request }, actual: response.status });
}
export const greetingReport = checkSiteSpec("greeting", statuses);
// Node's Request constructor forbids GET bodies. Model one explicitly.
await check({ method: "GET", url, body: new ReadableStream() }, 400);

for (const [path, status] of [["/", 200], ["/missing", 404]]) {
  const request = new Request(new URL(path, url));
  const asset = new Response("static", { status });
  const ASSETS = { fetch(input) { assert.equal(input, request); return asset; } };
  assert.equal(await edge.fetch(request, { ASSETS }), asset);
}
// Retired paths use the same ASSETS 404 as any missing page. Only the path selects the language.
for (const path of ["/docs", "/docs/", "/docs/language.md", "/docs/setup/core", "/es/docs", "/es/docs/", "/es/docs/setup/core", "/llms-full.txt", "/missing", "/es/missing", "/es/api/greeting"]) {
  const [lang, heading] = path.startsWith("/es/") ? ["es", "Página no encontrada"] : ["en", "Page not found"];
  for (const preference of ["en", "es"]) {
    const request = new Request(new URL(path, url), { headers: { "Accept-Language": preference, Cookie: "lang=" + preference } });
    const ASSETS = { fetch(input) {
      assert.equal(new URL(input.url).pathname, path.replace(/^\/es/, ""));
      return new Response("<h1>Page not found</h1>", { status: 404, headers: { "Content-Type": "text/html" } });
    } };
    const response = await edge.fetch(request, { ASSETS });
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("content-language"), lang);
    assert.equal(await response.text(), "<h1>" + heading + "</h1>");
  }
}

// CI checks the Worker before building the public site. Render the page in memory.
const nodePage = execFileSync(compiler, ["run", "node.blasto"], { cwd: root, encoding: "utf8", timeout: 60000 });
for (const [lang, ai, compute, intro] of [
  ["en", "AI Worker Mode", "Regular Compute Node", "Blasto Node works with Blasto Core."],
  ["es", "Modo de trabajo con IA", "Nodo de cómputo estándar", "Blasto Node funciona con Blasto Core."],
]) {
  const alternate = lang === "es" ? "en" : "es";
  const request = new Request(new URL((lang === "es" ? "/es" : "") + "/node/?a=1&b=2", url), {
    headers: { "Accept-Language": alternate, Cookie: "blasto_lang_preference=" + alternate },
  });
  const ASSETS = { fetch(input) {
    assert.equal(new URL(input.url).pathname, "/node/");
    return new Response(nodePage, { headers: { "Content-Type": "text/html" } });
  } };
  const response = await edge.fetch(request, { ASSETS });
  assert.equal(response.headers.get("Content-Language"), lang);
  const page = await response.text();
  assert.ok(page.includes('<html lang="' + lang + '" dir="ltr" data-module="core">'));
  assert.ok(page.includes('<script src="/lang.js"></script>'));
  assert.equal(response.headers.get("set-cookie"), null);
  const footer = page.slice(page.indexOf("<footer"));
  assert.ok(footer.includes('<a lang="' + alternate + '" href="' + (alternate === "es" ? "/es" : "") + '/node/?a=1&amp;b=2">'));
  assert.ok(footer.includes("data-blasto-theme-control"));
  assert.ok(page.includes("<p>" + intro));
  assert.ok(page.includes('href="' + (lang === "es" ? "/es" : "") + '/download/"'));
  assert.ok(page.includes("<h2>" + ai + "</h2>") && page.includes("<h2>" + compute + "</h2>"));
}
console.log("Checked all 24 Blasto greetings, the public endpoint, static file fallback and bilingual Node page.");

// The waitlist and billing closed when Blasto became free. Every method gets the same short answer.
// Nothing reads the body, calls another service, logs a request or uses an old setting.
const en = JSON.parse(readFileSync(new URL("i18n/locales/en.json", import.meta.url), "utf8"));
const es = JSON.parse(readFileSync(new URL("i18n/locales/es.json", import.meta.url), "utf8"));
const oldSettings = new Proxy({
  ADMIN_API_URL: "https://admin.test", BLASTO_ADMIN_URL: "https://admin.test", BLASTO_INVITE_SERVICE_SECRET: "old",
  BLASTO_INVITE_CODES: "OLD-CODE", STRIPE_SECRET_KEY: "old", STRIPE_WEBHOOK_SECRET: "old", TWILIO_AUTH_TOKEN: "old",
  TURNSTILE_SITE_KEY: "old", TURNSTILE_SECRET_KEY: "old", IDENTITY_PEPPER: "old", BLASTO_DATABASE: "d1", ALLOWED_ORIGINS: "*",
}, { get(_target, name) { assert.fail("Read the old setting " + String(name)); } });
const network = globalThis.fetch;
const consoles = Object.fromEntries(["log", "info", "warn", "error", "debug"].map(name => [name, console[name]]));
globalThis.fetch = () => assert.fail("A closed route must not call another service");
for (const name of Object.keys(consoles)) console[name] = () => assert.fail("A closed route must not log");
let closed = 0;
try {
  for (const [path, version, error] of [
    ...["/api/v1/waitlist", "/api/waitlist"].map(path => [path, "1", "WAITLIST_CLOSED"]),
    ...["/api/billing/plans", "/api/billing/checkout", "/api/billing/unknown", "/api/signup/trial", "/api/signup/status",
      "/api/webhooks/stripe"].map(path => [path, "2026-12-01", { code: "billing_closed" }]),
  ]) {
    for (const [query, accept, locale] of [["", "en", "en"], ["", "es-MX", "es"], ["?lang=es", "en", "es"], ["?lang=en", "es", "en"], ["", "fr", "en"]]) {
      for (const method of ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"]) {
        const request = new Request(new URL(path + query, url), {
          method, headers: { "Accept-Language": accept, Origin: "https://partner.test", Cookie: "session=private",
            "Content-Type": "application/json", "Stripe-Signature": "t=1,v1=old" },
          body: ["GET", "HEAD", "OPTIONS"].includes(method) ? undefined : JSON.stringify({ email: "ana@example.test", language: "de" }),
        });
        const response = await edge.fetch(request, oldSettings);
        const label = method + " " + path + query;
        assert.equal(response.status, 410, label);
        assert.equal(request.bodyUsed, false, label + " must not read the body");
        assert.equal(response.headers.get("Cache-Control"), "no-store", label);
        assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff", label);
        assert.equal(response.headers.get("Access-Control-Allow-Origin"), null, label);
        assert.equal(response.headers.get("Set-Cookie"), null, label);
        assert.deepEqual(await response.json(), { ok: false, api_version: version, error, locale,
          message: (locale === "es" ? es : en)["api.closed"] }, label);
        closed++;
      }
    }
  }
} finally {
  globalThis.fetch = network;
  Object.assign(console, consoles);
}
console.log("Checked " + closed + " closed waitlist and billing requests.");

// The former signup pages lead to the free downloads without their old query.
for (const [from, status, to] of [
  ["/signup/?plan=pulse&invite=private", 301, "/download/"], ["/trial/", 301, "/download/"],
  ["/signup/success/?session_id=private", 301, "/download/"], ["/signup/cancel/", 301, "/download/"],
  ["/es/signup/?plan=pulse", 301, "/es/download/"], ["/es/trial/", 301, "/es/download/"],
  ["/es/signup/success/?session_id=private", 301, "/es/download/"], ["/es/signup/cancel/", 301, "/es/download/"],
  ["/signup/?plan=pulse&lang=es", 302, "/es/download/"],
]) {
  const response = await edge.fetch(new Request(new URL(from, url)), { ASSETS: { fetch: () => assert.fail("Redirects must not fetch an asset") } });
  assert.equal(response.status, status, from);
  assert.equal(new URL(response.headers.get("Location"), url).href, new URL(to, url).href, from);
  assert.equal(response.headers.get("Set-Cookie"), null, from);
}
