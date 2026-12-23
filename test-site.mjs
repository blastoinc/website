import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { root, compiler } from "./paths.mjs";
import { readPosts } from "./posts.mjs";
import { spanishPage, spanishVideos } from "./i18n/site.mjs";
import { formatDate } from "./i18n/datetime.mjs";
import { prepareUpdates } from "./updates.mjs";

const pages = ["home", "pulse", "vibe", "bots", "core", "node", "blasto", "pricing", "blog", "updates"];
const paths = pages.map(name => name === "home" ? "/" : "/" + name + "/");
for (const name of [...pages, "signup", "trial", "signup-success", "signup-cancel", "post", "cloudflare", "contact", "videos", "missing"]) {
  execFileSync(compiler, ["test", name + ".blasto"], { cwd: root, stdio: "inherit" });
}

const assets = join(root, "public");
const retired = /^\/(?:es\/)?(?:docs(?:\/|$)|llms(?:-[\w-]+)?\.txt$)/i;
const html = new Map();
for (const file of readdirSync(assets, { recursive: true })) {
  const path = "/" + file.replaceAll("\\", "/").replace(/index\.html$/, "");
  assert.doesNotMatch(path, retired, "Unexpected documentation asset " + file);
  if (!file.endsWith(".html")) continue;
  html.set(path, readFileSync(join(assets, file), "utf8"));
}
const posts = readPosts(join(root, "blog/posts"));
const updates = prepareUpdates(readFileSync(join(root, "updates.json"), "utf8"));
for (const path of [...paths, "/signup/", "/trial/", "/signup/success/", "/signup/cancel/", "/blog/the-last-table/", "/contact/", "/cloudflare/", "/videos/", "/404.html",
  ...posts.map(p => "/blog/" + p.slug + "/"), ...updates.map(u => "/updates/" + u.day + "/")]) {
  assert.ok(html.has(path), "Missing page " + path);
}

const origin = "https://blasto.dev";
for (const [path, page] of html) {
  assert.match(page, /^<!doctype html>[\s\S]*<\/html>\s*$/i, path);
  const spanish = path === "/videos/" ? spanishPage(page) : spanishVideos(spanishPage(page));
  assert.doesNotMatch(page + spanish, /<iframe\b|youtube(?:-nocookie)?\.com|youtu\.be|blasto333|foreman|\bBlasto AI\b/i, path);
  assert.ok(spanish.includes('<html lang="es" dir="ltr">'), path);
  assert.ok(spanish.includes('href="?lang=en"') && spanish.includes('href="?lang=es"'), path);
  assert.ok(spanish.includes('>Inicio</a>') && spanish.includes('>Precios</a>'), path);
  for (const [, day, label] of page.matchAll(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})">([^<]*)<\/time>/g)) {
    assert.equal(label, formatDate(day, "en"), path);
    assert.ok(spanish.includes('datetime="' + day + '">' + formatDate(day, "es") + '</time>'), path);
  }
  const header = page.match(/<nav aria-label="Main">([\s\S]*?)<\/nav>/)?.[1] ?? "";
  const footer = page.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? "";
  for (const link of paths) {
    assert.ok(header.includes('href="' + link + '"') && footer.includes('href="' + link + '"'), path + " missing " + link);
  }
  assert.ok(footer.includes("Blasto Inc") && footer.includes('href="/videos/"'), path);
  for (const [, href] of (page + spanish).matchAll(/\s(?:href|src|poster)="([^"]+)"/gi)) {
    const url = new URL(href, origin + path);
    if (url.origin !== origin || url.pathname === "/api/greeting" || url.pathname.startsWith("/api/billing/") ||
        url.pathname.startsWith("/api/signup/") || url.pathname === "/api/webhooks/stripe") continue;
    assert.doesNotMatch(url.pathname, retired, path + " → " + href);
    const target = html.get(url.pathname);
    const message = path + " → " + href;
    if (target !== undefined) {
      if (url.hash) assert.ok(target.includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'), message);
    } else {
      assert.ok(statSync(join(assets, url.pathname), { throwIfNoEntry: false })?.isFile(), message);
    }
  }
}
const mainContent = path => html.get(path).match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
const deployment = JSON.parse(readFileSync(join(root, "spec/deployment.json"), "utf8"));
assert.equal(deployment.version, 5);
assert.equal(JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8")).upload_source_maps, false);
for (const path of deployment.comparison) {
  const content = mainContent(path);
  assert.ok(content.includes('id="deployment"'), path);
  for (const slot of ["local", "self-hosted"]) {
    assert.ok(content.includes('data-preview="' + slot + '"'), path);
  }
  for (const page of [content, spanishPage(content)]) {
    for (const term of ["Cloudflare Workers", "Docker Hub", "SQLite", "Postgres", "MinIO", "SMTP",
      "http://localhost", "https://*.localhost", "Caddy", "--no-worker"]) {
      assert.ok(page.includes(term), path + " missing " + term);
    }
  }
  assert.ok(spanishPage(content).includes("Instalación local con un clic"), path);
}
for (const path of deployment.summary) {
  assert.ok(mainContent(path).includes('href="/cloudflare/#deployment"'), path);
}

const coreContent = mainContent("/core/");
assert.ok(coreContent.includes('href="/node/"'));
assert.ok(coreContent.includes("<small>Included free with Blasto Core</small>"));
assert.ok(spanishPage(coreContent).includes("<small>Incluido gratis con Blasto Core</small>"));
assert.doesNotMatch(html.get("/node/"), /href="\/docs/);
const nodeContent = mainContent("/node/");
for (const href of ["/core/", "/#waitlist", "/signup/?plan=complete", "/pricing/"]) {
  assert.ok(nodeContent.includes('href="' + href + '"'), href);
}

// Every player is click-to-play, with a local poster and matching captions.
function checkVideos(page, names) {
  const players = page.match(/<video\b[\s\S]*?<\/video>/g) ?? [];
  assert.equal(players.length, names.length);
  names.forEach((name, i) => {
    const [lang, label] = name.endsWith("-es") ? ["es", "Español"] : ["en", "English"];
    const file = "blasto-" + name + "-20261222";
    assert.match(players[i], /^<video[^>]+ preload="none" controls playsinline /);
    assert.doesNotMatch(players[i], /autoplay/);
    for (const text of ['poster="/videos/' + file + '.jpg"',
      '<source src="https://videos.blasto.dev/' + file + '.mp4" type="video/mp4">',
      '<track kind="captions" srclang="' + lang + '" label="' + label + '" src="/videos/' + file + '.vtt" default>']) {
      assert.ok(players[i].includes(text), text);
    }
  });
}
for (const [path, name] of [["/", "inc-short"], ["/vibe/", "vibe"], ["/bots/", "bots"], ["/pulse/", "pulse"], ["/node/", "node"]]) {
  checkVideos(html.get(path), [name]);
  checkVideos(spanishVideos(spanishPage(html.get(path))), [name + "-es"]);
}
assert.ok(html.get("/").indexOf("<video") < html.get("/").indexOf("<h1>"), "The promo leads the homepage");
const cuts = ["inc-short", "pulse", "vibe", "bots", "node", "command-center"];
checkVideos(spanishPage(html.get("/videos/")), [...cuts, ...cuts.map(name => name + "-es")]);
assert.match(html.get("/blasto/"), /<video[^>]+poster="\/blasto-film.jpg"[\s\S]*?<source src="\/blasto.mp4"/);

for (const path of ["/signup/", "/trial/", "/signup/success/", "/signup/cancel/"]) {
  const page = html.get(path);
  assert.match(page, /<script type="module" src="\/signup\/signup\.js"><\/script>/);
  assert.ok(page.includes('href="/signup/signup.css"'));
  assert.doesNotMatch(page, /<style\b|\s(?:style|on\w+)\s*=|<script\b(?![^>]*\bsrc=)/i);
}
console.log("Checked " + html.size + " pages and their internal links.");

for (const path of ["/", "/contact/"]) {
  const content = mainContent(path);
  assert.ok(content.includes('id="waitlist"'));
  assert.ok(content.includes('action="/api/v1/waitlist"'));
  assert.ok(content.includes('src="/waitlist.js"'));
  for (const field of ["name", "email", "company", "use_case"]) {
    assert.ok(content.includes('name="' + field + '"'));
  }
}
