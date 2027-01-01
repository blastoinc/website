// Check the deployed bytes against this build without executing remote scripts.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { localizedPage } from "./i18n/site.mjs";

const origin = "https://blasto.dev/";
const videos = ["inc-short", "vibe", "bots", "pulse", "node", "command-center"]
  .flatMap(name => [name, name + "-es"])
  .flatMap(name => ["jpg", "vtt"].map(type => "videos/blasto-" + name + "-20261222." + type))
  .concat(["short", "medium"]
    .flatMap(name => ["jpg", "vtt"].map(type => "videos/blasto-inc-" + name + "-v2-20261223." + type)));
const screenshots = (await readdir(new URL("public/screenshots/", import.meta.url))).map(file => "screenshots/" + file);
const assets = [
  ...videos, ...screenshots,
  "pulse/index.html", "vibe/index.html", "bots/index.html", "core/index.html", "node/index.html", "app-forge/index.html", "blasto/index.html", "blasto/guide/index.html", "blasto/intake/index.html", "blasto/guide.md", "llms.txt", "guide.js", "pricing/index.html", "download/index.html", "blasto-release-key.asc",
  "blog/index.html", "updates/index.html", "updates/feed.xml",
  "i18n/datetime.mjs", "i18n/languages.mjs", "i18n/cloud.mjs",
  "cloudflare/index.html", "cloudflare/guide.css", "cloudflare/guide.js",
  "lang.js", "ui/theme-head.js", "ui/blasto-ui.js", "ui/blasto-ui.css", "ui/version.json", "lightbox.js", "lightbox.css",
  "fonts/geist.woff2", "fonts/geist-mono.woff2", "fonts/outfit.woff2",
  "i18n/playground.mjs", "action.js", "index.html", "nav.js", "app.js", "styles.css", "runner.js", "mark.svg", "stack.svg",
  "blasto.mp4", "blasto-film.jpg", "blasto-banner.png", "blasto-social.png", "blasto-repair.png", "blasto-forge-desktop.png", "blasto-quick-desktop.png", "walkthrough.css", "walkthrough.js",
  "fonts/inter.woff2", "fonts/space-grotesk.woff2", "demos/index.json", "demos/hashes.js",
  "contact/index.html", "contact/contact.css", "videos.js", "videos/index.html",
  "demos/workers/hello.js", "demos/workers/gate.js", "demos/workers/cart.js",
  "demos/hello.wasm", "demos/gate.wasm", "demos/cart.wasm"
];
const pages = assets.filter(file => file.endsWith(".html"));
async function verify(file, path = file.replace(/index\.html$/, "")) {
  const result = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(12000) });
  assert.equal(result.status, file === "404.html" ? 404 : 200, path + " status");
  const policy = result.headers.get("content-security-policy") || "";
  if (!path) {
    assert.match(policy, /worker-src 'self'/);
    assert.match(policy, /img-src 'self' data: https:\/\/videos\.blasto\.dev/);
    assert.match(policy, /media-src 'self' https:\/\/videos\.blasto\.dev/);
    assert.match(policy, /script-src 'self'(?:;|$)/);
    assert.match(policy, /connect-src 'self'(?:;|$)/);
    assert.doesNotMatch(policy, /frame-src/);
    assert.doesNotMatch(policy, /wasm-unsafe-eval/);
  }
  if (file.startsWith("demos/workers/")) {
    assert.match(policy, /script-src 'wasm-unsafe-eval'/);
    assert.match(policy, /connect-src 'none'/);
    assert.match(policy, /worker-src 'none'/);
  }
  if (file.endsWith(".mp4")) assert.match(result.headers.get("content-type") || "", /^video\/mp4/);
  if (file.endsWith(".jpg")) assert.match(result.headers.get("content-type") || "", /^image\/jpeg/);
  if (file.endsWith(".webp")) assert.match(result.headers.get("content-type") || "", /^image\/webp/);
  if (file.endsWith(".vtt")) assert.match(result.headers.get("content-type") || "", /^text\/vtt/);
  if (file.endsWith(".md")) assert.match(result.headers.get("content-type") || "", /^text\/markdown/);
  if (file.endsWith(".txt")) assert.match(result.headers.get("content-type") || "", /^text\/plain/);
  if (file.endsWith(".wasm")) assert.match(result.headers.get("content-type") || "", /^application\/wasm/);
  let bytes = await readFile(new URL("public/" + file, import.meta.url));
  if (file.endsWith(".html")) {
    const lang = path.startsWith("es/") ? "es" : "en";
    assert.equal(result.headers.get("content-language"), lang, path + " language");
    bytes = Buffer.from(localizedPage(bytes.toString("utf8"), "/" + path.replace(/^es\//, ""), lang));
  }
  assert.equal(result.headers.get("set-cookie"), null, path + " sets a cookie");
  assert.ok(bytes.equals(Buffer.from(await result.arrayBuffer())), path + " differs from the tested build");
}

// Old language links and signup pages must reach the matching path.
async function verifyRedirect(path, target, status = 302) {
  const result = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(12000) });
  assert.equal(result.status, status, path + " status");
  assert.equal(result.headers.get("location"), origin + target, path + " redirect");
}

// Signup, billing and the waitlist have ended. Send no data.
async function verifyClosed(path, code) {
  const result = await fetch(origin + path, { method: "POST", redirect: "error", signal: AbortSignal.timeout(12000) });
  assert.equal(result.status, 410, path + " status");
  const { error, message } = await result.json();
  assert.equal(error.code ?? error, code, path);
  assert.ok(message, path);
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

// Every file of a released app must be public before the page offers it.
const downloads = JSON.parse(await readFile(new URL("spec/downloads.blastospec", import.meta.url), "utf8"));
const installers = downloads.released.flatMap(app => [...downloads.apps[app], "SHA256SUMS", "SHA256SUMS.asc"]
  .map(file => downloads.address.replace("{app}", app).replace("{file}", file)));
async function verifyInstaller(url) {
  // GitHub answers with the address of the latest release, then with its file storage.
  const result = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(12000) });
  assert.equal(result.status, 200, url);
  const { protocol, hostname } = new URL(result.url);
  assert.ok(protocol === "https:" && (hostname === "github.com" || hostname.endsWith(".githubusercontent.com")), url + " left GitHub");
}

for (let attempt = 1; ; attempt++) {
  try {
    await verifyGreeting();
    await Promise.all(installers.map(verifyInstaller));
    await Promise.all(assets.map(file => verify(file)));
    await Promise.all(pages.map(file => verify(file, "es/" + file.replace(/index\.html$/, ""))));
    await Promise.all([["?lang=es", "es/"], ["vibe/?lang=es", "es/vibe/"], ["es/vibe/?lang=en", "vibe/"], ["es", "es/"]]
      .map(([path, target]) => verifyRedirect(path, target)));
    await Promise.all(["signup/", "trial/", "signup/success/", "signup/cancel/"].flatMap(path => ["", "es/"]
      .map(prefix => verifyRedirect(prefix + path + "?plan=old", prefix + "download/", 301))));
    await Promise.all([["api/v1/waitlist", "WAITLIST_CLOSED"], ["api/waitlist", "WAITLIST_CLOSED"],
      ["api/billing/plans", "billing_closed"], ["api/signup/trial", "billing_closed"], ["api/webhooks/stripe", "billing_closed"]]
      .map(([path, code]) => verifyClosed(path, code)));
    await Promise.all(["missing-page", "es/missing-page", "docs", "docs/", "docs/language.md", "es/docs/", "llms-full.txt"]
      .map(path => verify("404.html", path)));
    console.log("Verified the greeting, HTTPS, CSP, 404, " + pages.length + " Spanish pages and " + assets.length + " assets at " + origin);
    break;
  } catch (error) {
    if (attempt >= 20) throw error;
    console.log("Waiting for DNS, TLS or asset propagation.", error.cause?.code || error.message);
    await delay(15000);
  }
}
