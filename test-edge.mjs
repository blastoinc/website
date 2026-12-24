// Test the actual Blasto module offline. Only the static Wasm import and
// Cloudflare's request metadata and asset binding need stand-ins.
import assert from "node:assert/strict";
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
  ["en", "AI Worker Mode", "Regular Compute Node", "Blasto Node is included free with Blasto Core."],
  ["es", "Modo de trabajo con IA", "Nodo de cómputo estándar", "Blasto Node se incluye gratis con Blasto Core."],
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
  assert.ok(page.includes('href="' + (lang === "es" ? "/es" : "") + '/#waitlist"'));
  assert.ok(page.includes("<h2>" + ai + "</h2>") && page.includes("<h2>" + compute + "</h2>"));
}
console.log("Checked all 24 Blasto greetings, the public endpoint, static file fallback and bilingual Node page.");

{
  const endpoint = "https://blasto.dev/api/v1/waitlist";
  const turnstile = { TURNSTILE_SITE_KEY: "site-key", TURNSTILE_SECRET_KEY: "secret-key" };
  const send = (data, env = {}) => edge.fetch(new Request(endpoint, {
    method: "POST", body: JSON.stringify(data),
    headers: { "Content-Type": "application/json", Origin: "https://blasto.dev", Cookie: "blasto_session=private" },
  }), { ...turnstile, ...env });
  const siteverify = options => {
    const token = new URLSearchParams(options?.body).get("response") || "";
    if (!token.startsWith("ok:")) return { success: false };
    const [, action, hostname] = token.split(":");
    return { success: true, action, hostname: hostname || "blasto.dev" };
  };
  const preflight = await edge.fetch(new Request(endpoint, { method: "OPTIONS" }), {});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(preflight.headers.get("Access-Control-Allow-Headers"), "Content-Type");
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"), null);
  assert.equal((await edge.fetch(new Request(endpoint), {})).status, 405);

  const original = globalThis.fetch;
  const calls = [];
  const success = { api_version: "1", ok: true, data: { request: { id: "123", status: "pending" } } };
  const valid = { name: " Ana ", email: " ANA@example.org ", "cf-turnstile-response": "ok:waitlist" };
  try {
    globalThis.fetch = async (url, options) => {
      if (String(url).includes("/turnstile/v0/siteverify")) return Response.json(siteverify(options));
      calls.push(new Request(url, options));
      return Response.json(success);
    };
    for (const input of [null, {}, { ...valid, name: " " }, { ...valid, email: "bad" }, { ...valid, company: [] }]) {
      const response = await send(input);
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error, "INVALID_INPUT");
    }
    assert.equal(calls.length, 0);
    const response = await send({ ...valid, company: " Example ", use_case: " Testing ", language: "es-MX",
      source: "other", note: "ignored" }, { ADMIN_API_URL: "https://admin.test/", BLASTO_ADMIN_URL: "https://other.test" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), success);
    assert.equal(calls[0].url, "https://admin.test/api/v1/waitlist");
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].redirect, "manual");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://blasto.dev");
    assert.equal(calls[0].headers.get("Origin"), null);
    assert.equal(calls[0].headers.get("Cookie"), null);
    assert.deepEqual(await calls[0].json(), { name: "Ana", email: "ana@example.org", company: "Example",
      use_case: "Testing", language: "es", source: "website" });
    await send(valid, { BLASTO_ADMIN_URL: "https://other.test" });
    await send(valid);
    assert.equal(calls[1].url, "https://other.test/api/v1/waitlist");
    assert.equal(calls[2].url, "https://admin.blasto.dev/api/v1/waitlist");
    assert.equal((await calls[2].json()).language, "en");
    const failure = { ok: false, api_version: "1", error: "INVALID_INPUT", message: "Invalid input.", locale: "en" };
    globalThis.fetch = async (url, options) => String(url).includes("/turnstile/v0/siteverify")
      ? Response.json(siteverify(options)) : Response.json(failure, { status: 400 });
    const rejected = await send(valid);
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), failure);
    globalThis.fetch = async (url, options) => String(url).includes("/turnstile/v0/siteverify")
      ? Response.json(siteverify(options)) : Response.json(failure, { status: 307, headers: { Location: "/other" } });
    const redirect = await send(valid);
    assert.equal(redirect.status, 502);
    assert.equal((await redirect.json()).error, "WAITLIST_UNAVAILABLE");
    globalThis.fetch = async (url, options) => {
      if (String(url).includes("/turnstile/v0/siteverify")) return Response.json(siteverify(options));
      throw new Error("offline");
    };
    const offline = await send({ ...valid, language: "es" });
    assert.equal(offline.status, 502);
    assert.equal((await offline.json()).locale, "es");
    globalThis.fetch = async (url, options) => {
      if (String(url).includes("/turnstile/v0/siteverify")) return Response.json(siteverify(options));
      calls.push(new Request(url, options));
      return Response.json(success);
    };
    const before = calls.length;
    assert.equal((await send({ ...valid, "cf-turnstile-response": "" })).status, 400);
    assert.equal((await send({ ...valid, "cf-turnstile-response": "bad" })).status, 403);
    assert.equal((await send({ ...valid, "cf-turnstile-response": "ok:signup" })).status, 403);
    assert.equal((await send({ ...valid, "cf-turnstile-response": "ok:waitlist:evil.test" })).status, 403);
    assert.equal((await send(valid, { TURNSTILE_SECRET_KEY: "" })).status, 503);
    assert.equal((await send(valid, { TURNSTILE_SITE_KEY: "" })).status, 503);
    assert.equal(calls.length, before);
  } finally {
    globalThis.fetch = original;
  }
}

// Exercise billing through the public dispatcher as well as its direct adapter.
for (const [path, method, status, code] of [
  ["/api/billing/plans", "GET", 200],
  ["/api/billing/plans", "POST", 405, "method_not_allowed"],
  ["/api/signup/status", "GET", 400, "invalid_session"],
  ["/api/signup/unknown", "GET", 404, "not_found"],
  ["/api/webhooks/stripe", "POST", 400, "invalid_signature"],
]) {
  const response = await edge.fetch(new Request(new URL(path, url), { method }), {});
  assert.equal(response.status, status, path);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  const body = await response.json();
  assert.equal(body.api_version, "2026-12-01");
  assert.equal(body.error?.code, code);
}

for (const origin of ["*", "https://partner.test", "https://partner.test.invalid"]) {
  const response = await edge.fetch(new Request(new URL("/api/waitlist?lang=es", url), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/jsonp" },
  }), { ALLOWED_ORIGINS: "*, https://partner.test" });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin === "https://partner.test" ? origin : null);
  assert.equal((await response.json()).locale, "es");
}
