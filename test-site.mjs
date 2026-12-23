import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { root, compiler } from "./paths.mjs";
import { readPosts } from "./posts.mjs";
import { localizedPage, spanishPage } from "./i18n/site.mjs";
import { formatDate } from "./i18n/datetime.mjs";
import { prepareUpdates } from "./updates.mjs";

const pages = ["home", "pulse", "vibe", "bots", "core", "core-safety", "node", "blasto", "pricing", "blog", "updates"];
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
for (const path of [...paths, "/signup/", "/trial/", "/signup/success/", "/signup/cancel/", "/blog/the-last-table/", "/contact/", "/cloudflare/", "/404.html",
  ...posts.map(p => "/blog/" + p.slug + "/"), ...updates.map(u => "/updates/" + u.day + "/")]) {
  assert.ok(html.has(path), "Missing page " + path);
}

// videos.blasto stays in the repository, but its page is no longer published.
assert.ok(!html.has("/videos/"), "Remove the stale public/videos/index.html left by an earlier build");

const origin = "https://blasto.dev";
for (const [path, page] of html) {
  assert.match(page, /^<!doctype html>[\s\S]*<\/html>\s*$/i, path);
  const english = localizedPage(page, path, "en");
  const spanish = localizedPage(page, path, "es");
  assert.doesNotMatch(page + spanish, /<iframe\b|youtube(?:-nocookie)?\.com|youtu\.be|blasto333|foreman|\bBlasto AI\b/i, path);
  assert.ok(spanish.includes('<html lang="es" dir="ltr">'), path);
  for (const [lang, view] of [["en", english], ["es", spanish]]) {
    for (const [code, prefix] of [["en", ""], ["es", "/es"]]) {
      assert.ok(view.includes('<a lang="' + code + '" href="' + prefix + path + '"' + (code === lang ? ' aria-current="true">' : ">")), path);
      if (path !== "/404.html") {
        assert.ok(view.includes('<link rel="alternate" hreflang="' + code + '" href="' + origin + prefix + path + '">'), path);
      }
    }
    if (path !== "/404.html") {
      assert.ok(view.includes('<link rel="canonical" href="' + origin + (lang === "es" ? "/es" : "") + path + '">'), path);
    }
  }
  for (const link of paths) assert.ok(spanish.includes('<a href="/es' + link + '"'), path + " missing /es" + link);
  assert.ok(spanish.includes('<a href="/es/#waitlist">') && spanish.includes('action="/api/v1/waitlist"') === page.includes('action="/api/v1/waitlist"'), path);
  // Every link to a page keeps Spanish visitors on /es/, except the switcher's English link.
  for (const [tag, href] of spanish.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>/g)) {
    const url = new URL(href, origin + "/es" + path);
    if (url.origin !== origin || tag.startsWith('<a lang="en"')) continue;
    if (html.has(url.pathname)) assert.fail(path + " leaves Spanish through " + href);
  }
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
  assert.ok(footer.includes("Blasto Inc"), path);
  assert.doesNotMatch(english + spanish, /href="(?:https:\/\/blasto\.dev)?(?:\/es)?\/videos(?:\/?["?#])/, path + " links to /videos/");
  for (const [, href] of (english + spanish).matchAll(/\s(?:href|src|poster)="([^"]+)"/gi)) {
    const url = new URL(href, origin + path);
    if (url.origin !== origin || url.pathname === "/api/greeting" || url.pathname.startsWith("/api/billing/") ||
        url.pathname.startsWith("/api/signup/") || url.pathname === "/api/webhooks/stripe") continue;
    assert.doesNotMatch(url.pathname, retired, path + " → " + href);
    const target = html.get(url.pathname.replace(/^\/es\//, "/"));
    const message = path + " → " + href;
    if (target !== undefined) {
      if (url.hash) assert.ok(target.includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'), message);
    } else {
      assert.ok(statSync(join(assets, url.pathname), { throwIfNoEntry: false })?.isFile(), message);
    }
  }
}
const mainContent = path => html.get(path).match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
const deployment = JSON.parse(readFileSync(join(root, "spec/deployment.blastospec"), "utf8"));
assert.equal(deployment.version, 5);
assert.equal(JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8")).upload_source_maps, false);
for (const path of deployment.comparison) {
  const content = mainContent(path);
  assert.ok(content.includes('id="deployment"'), path);
  for (const slot of ["node", "self-hosted"]) {
    assert.ok(content.includes('data-preview="' + slot + '"'), path);
  }
  for (const page of [content, spanishPage(content)]) {
    const section = page.match(/<section class="deployment[\s\S]*?<\/section>/)[0];
    for (const term of ["Cloudflare Workers", "Hyperdrive", "MySQL", "D1", "HTTPS", "Blasto Node", "PlanetScale", "Docker Desktop", "Command Center"]) {
      assert.ok(section.includes(term), path + " missing " + term);
    }
    // Customers sign in, enter a domain and may need Docker Desktop. Keep other operator settings in the repository docs.
    assert.doesNotMatch(section, /--\w|\bAPI\b|\btokens?\b|Docker(?! Desktop)|localhost/i, path);
  }
  assert.ok(spanishPage(content).includes("Inicie sesión en el navegador"), path);
}
for (const path of deployment.summary) {
  assert.ok(mainContent(path).includes('href="/cloudflare/#deployment"'), path);
}

const coreContent = mainContent("/core/");
const safetyContent = mainContent("/core-safety/");
const safetyRepo = "https://github.com/blastoinc/core-safety";
for (const [prefix, core, safety] of [
  ["", coreContent, safetyContent],
  ["/es", localizedPage(coreContent, "/core/", "es"), localizedPage(safetyContent, "/core-safety/", "es")],
]) {
  assert.ok(core.includes(`href="${prefix}/core-safety/"`));
  for (const content of [core, safety]) assert.ok(content.includes(`href="${safetyRepo}"`));
  assert.ok(safety.includes(`href="${safetyRepo}/tree/main/docs"`));
  assert.doesNotMatch(core + safety, /\u2014/u);
}
assert.ok(spanishPage(coreContent).includes("Controles de seguridad en cada solicitud"));
assert.ok(spanishPage(safetyContent).includes("Apoyo en momentos de crisis"));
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
// Only the homepage has a video, with a Spanish cut on /es/.
for (const [path, page] of html) {
  checkVideos(localizedPage(page, path, "en"), path === "/" ? ["inc-short"] : []);
  checkVideos(localizedPage(page, path, "es"), path === "/" ? ["inc-short-es"] : []);
}
assert.ok(html.get("/").indexOf("<video") < html.get("/").indexOf("<h1>"), "The promo leads the homepage");

// Vibe and Bots lead the homepage in both languages, straight after the promo.
for (const [lang, page] of [["en", mainContent("/")], ["es", localizedPage(mainContent("/"), "/", "es")]]) {
  const cards = [...page.matchAll(/<a class="product" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(cards.slice(0, 6), ["/vibe/", "/bots/", "/pulse/", "/core/", "/node/", "/blasto/"].map(link => (lang === "es" ? "/es" : "") + link));
  const shots = [...page.matchAll(/<img src="\/screenshots\/(\d\d)-[\w-]+-(en|es)\.webp" width="\d+" height="\d+" loading="lazy" alt="[^"]+">/g)];
  assert.deepEqual(shots.map(match => match[1]), ["01", "03", "04", "02", "05", "06", "07", "08", "12", "13", "17", "19"]);
  assert.ok(shots.every(match => match[2] === lang), lang);
  assert.ok(page.indexOf("<video") < shots[0].index && shots[2].index < page.indexOf('id="projects"'));
}
for (const suffix of ["", "-es"]) {
  // Customers connect Blasto Node through the browser, never with a token.
  assert.doesNotMatch(readFileSync(join(root, "public/videos/blasto-node" + suffix + "-20261222.vtt"), "utf8"), /\btokens?\b/i);
}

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
