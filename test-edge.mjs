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
// Retired paths use the same ASSETS 404 and language negotiation as any missing page.
for (const path of ["/docs", "/docs/", "/docs/language.md", "/docs/setup/core", "/es/docs", "/es/docs/", "/es/docs/setup/core", "/llms.txt"]) {
  for (const [lang, heading] of [["en", "Page not found"], ["es", "Página no encontrada"]]) {
    const request = new Request(new URL(path, url), { headers: { "Accept-Language": lang } });
    const ASSETS = { fetch(input) {
      assert.equal(input, request);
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
  ["en", "AI Worker Mode", "Regular Compute Node", "Blasto Node is a free desktop app included with Blasto Core."],
  ["es", "Modo de trabajo con IA", "Nodo de cómputo estándar", "Blasto Node es una aplicación de escritorio gratuita incluida con Blasto Core."],
]) {
  const request = new Request(new URL("/node/?lang=" + lang, url));
  const ASSETS = { fetch(input) {
    assert.equal(new URL(input.url).pathname, "/node/");
    return new Response(nodePage, { headers: { "Content-Type": "text/html" } });
  } };
  const response = await edge.fetch(request, { ASSETS });
  assert.equal(response.headers.get("Content-Language"), lang);
  const page = await response.text();
  assert.ok(page.includes('<html lang="' + lang + '" dir="ltr">'));
  assert.ok(page.includes("<p>" + intro));
  assert.ok(page.includes("<h2>" + ai + "</h2>") && page.includes("<h2>" + compute + "</h2>"));
}
console.log("Checked all 24 Blasto greetings, the public endpoint, static file fallback and bilingual Node page.");
