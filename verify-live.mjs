// Check the deployed bytes against this build without executing remote scripts.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const origin = "https://blasto.dev/";
const videos = ["inc-short", "vibe", "bots", "pulse", "node", "command-center"]
  .flatMap(name => [name, name + "-es"])
  .flatMap(name => ["jpg", "vtt"].map(type => "videos/blasto-" + name + "-20261222." + type));
const assets = [
  "videos/index.html", ...videos,
  "pulse/index.html", "vibe/index.html", "bots/index.html", "core/index.html", "node/index.html", "blasto/index.html", "pricing/index.html",
  "blog/index.html", "updates/index.html", "updates/feed.xml",
  "i18n/datetime.mjs", "i18n/languages.mjs", "i18n/cloud.mjs",
  "cloudflare/index.html", "cloudflare/guide.css", "cloudflare/guide.js",
  "index.html", "app.js", "styles.css", "runner.js", "mark.svg", "stack.svg",
  "blasto.mp4", "blasto-film.jpg", "blasto-banner.png", "blasto-social.png", "blasto-repair.png", "walkthrough.css", "walkthrough.js",
  "fonts/inter.woff2", "fonts/space-grotesk.woff2", "demos/index.json", "demos/hashes.js",
  "contact/index.html", "contact/contact.css",
  "signup/index.html", "trial/index.html", "signup/success/index.html", "signup/cancel/index.html", "signup/signup.css", "signup/signup.js",
  "demos/workers/hello.js", "demos/workers/gate.js", "demos/workers/cart.js",
  "demos/hello.wasm", "demos/gate.wasm", "demos/cart.wasm"
];
async function verify(file, path = file.replace(/index\.html$/, "")) {
  const result = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(12000) });
  assert.equal(result.status, file === "404.html" ? 404 : 200, path + " status");
  const policy = result.headers.get("content-security-policy") || "";
  if (!path) {
    assert.match(policy, /worker-src 'self'/);
    assert.match(policy, /media-src 'self' https:\/\/videos\.blasto\.dev/);
    assert.doesNotMatch(policy, /wasm-unsafe-eval/);
  }
  if (file.startsWith("demos/workers/")) {
    assert.match(policy, /script-src 'wasm-unsafe-eval'/);
    assert.match(policy, /connect-src 'none'/);
    assert.match(policy, /worker-src 'none'/);
  }
  if (file.endsWith(".mp4")) assert.match(result.headers.get("content-type") || "", /^video\/mp4/);
  if (file.endsWith(".jpg")) assert.match(result.headers.get("content-type") || "", /^image\/jpeg/);
  if (file.endsWith(".vtt")) assert.match(result.headers.get("content-type") || "", /^text\/vtt/);
  if (file.endsWith(".wasm")) assert.match(result.headers.get("content-type") || "", /^application\/wasm/);
  const bytes = await readFile(new URL("public/" + file, import.meta.url));
  assert.ok(bytes.equals(Buffer.from(await result.arrayBuffer())), path + " differs from the tested build");
}

async function verifyGreeting() {
  const result = await fetch(origin + "api/greeting", {
    redirect: "error", signal: AbortSignal.timeout(12000),
  });
  assert.equal(result.status, 200);
  assert.match(result.headers.get("content-type") || "", /^application\/json/);
  assert.match(result.headers.get("cache-control") || "", /no-store/);
  const data = await result.json();
  assert.deepEqual(Object.keys(data).sort(), ["colo", "greeting", "utc"]);
  const date = new Date(data.utc);
  assert.ok(Math.abs(date.getTime() - Date.now()) < 60000, "Expected a fresh server time");
  const hour = date.getUTCHours();
  assert.equal(data.greeting, hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  assert.ok(data.colo === null || /^[A-Z]{3}$/.test(data.colo));
}

for (let attempt = 1; ; attempt++) {
  try {
    await verifyGreeting();
    await Promise.all(assets.map(file => verify(file)));
    await Promise.all(["missing-page", "docs", "docs/", "docs/language.md", "es/docs/", "llms.txt"]
      .map(path => verify("404.html", path)));
    console.log("Verified the greeting, HTTPS, CSP, 404 and " + assets.length + " assets at " + origin);
    break;
  } catch (error) {
    if (attempt >= 20) throw error;
    console.log("Waiting for DNS, TLS or asset propagation.", error.cause?.code || error.message);
    await delay(15000);
  }
}
