import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { root, compiler } from "./paths.mjs";
import { readPosts } from "./posts.mjs";
import { localizedAsset, localizedPage, spanishPage } from "./i18n/site.mjs";
import { formatDate } from "./i18n/datetime.mjs";
import { prepareUpdates } from "./updates.mjs";

const pages = ["home", "pulse", "vibe", "bots", "core", "node", "app-forge", "os", "blasto", "pricing", "blog", "updates", "videos"];
const paths = [...pages.map(name => name === "home" ? "/" : "/" + name + "/"), "/blasto/guide/"];
for (const name of [...pages, "download", "guide", "intake", "post", "cloudflare", "contact", "videos", "missing"]) {
  execFileSync(compiler, ["test", name + ".blasto"], { cwd: root, stdio: "inherit" });
}

const assets = join(root, "public");
// The language guide and /llms.txt are public. Product documentation is not.
const retired = /^\/(?:es\/)?(?:docs(?:\/|$)|llms-[\w-]+\.txt$)/i;
const html = new Map();
// Check public copy, including caption text split over multiple lines.
const excludedCopy = /blasto[ -]?clean|blasto333|foreman|\bBlasto AI\b|\b(?:astra|gpt|claude|opus|sonnet|haiku|gemini|grok|llama(?: guard)?|qwen|deepseek|mistral|codex)[\s-]*v?\d/i;
const brandedCopy = /blasto[ -]?clean|blasto333|foreman|\bBlasto AI\b/i;
for (const file of readdirSync(assets, { recursive: true })) {
  const path = "/" + file.replaceAll("\\", "/").replace(/index\.html$/, "");
  assert.doesNotMatch(path, retired, "Unexpected documentation asset " + file);
  if (/\.(?:vtt|m?js|json|xml|txt|md|svg|css)$/i.test(file)) {
    const text = readFileSync(join(assets, file), "utf8");
    assert.doesNotMatch(text, file === "blasto/guide.md" ? brandedCopy : excludedCopy, file);
  }
  if (!file.endsWith(".html")) continue;
  html.set(path, readFileSync(join(assets, file), "utf8"));
}
const posts = readPosts(join(root, "blog/posts"));
const updates = prepareUpdates(readFileSync(join(root, "updates.json"), "utf8"));
for (const path of [...paths, "/download/", "/blasto/intake/", "/blog/the-last-table/", "/contact/", "/cloudflare/", "/404.html",
  ...posts.map(p => "/blog/" + p.slug + "/"), ...updates.map(u => "/updates/" + u.day + "/")]) {
  assert.ok(html.has(path), "Missing page " + path);
}

assert.ok(html.has("/videos/"), "Missing page /videos/");

const appearance = JSON.parse(readFileSync(join(root, "spec/visual-refresh.blastospec"), "utf8"));
assert.deepEqual(JSON.parse(readFileSync(join(assets, "ui/version.json"), "utf8")),
  { version: appearance.ui, theme: appearance.themes });
const bootstrap = readFileSync(join(assets, "ui/theme-head.js"), "utf8");
for (const [cookie, stored, expected] of [
  ["", null, "system"], ["", "light", "light"], ["", "invalid", "system"],
  ["a=1; blasto_theme_preference=dark", "light", "dark"], ["blasto_theme_preference=system", "dark", "system"],
]) {
  let theme;
  vm.runInNewContext(bootstrap, {
    document: { cookie, documentElement: { setAttribute(name, value) { assert.equal(name, "data-theme"); theme = value; } } },
    localStorage: { getItem(key) { assert.equal(key, "blasto.theme_preference"); return stored; } },
  });
  assert.equal(theme, expected);
}
const origin = "https://blasto.dev";
for (const [path, page] of html) {
  assert.match(page, /^<!doctype html>[\s\S]*<\/html>\s*$/i, path);
  const english = localizedPage(page, path, "en");
  const spanish = localizedPage(page, path, "es");
  assert.doesNotMatch(page + spanish, /<iframe\b|youtube(?:-nocookie)?\.com|youtu\.be/i, path);
  assert.doesNotMatch(english + spanish, path === "/blasto/guide/" ? brandedCopy : excludedCopy, path);
  const module = path.match(/^\/(vibe|bots|pulse|core|node)\/$/)?.[1];
  const signature = module === "node" ? "core" : module;
  const attribute = signature ? ' data-module="' + signature + '"' : "";
  for (const [lang, view] of [["en", english], ["es", spanish]]) {
    assert.ok(view.includes('<html lang="' + lang + '" dir="ltr"' + attribute + '>'), path);
    assert.match(view, /<head>\s*<meta charset="utf-8">\s*<script src="\/ui\/theme-head\.js"><\/script>\s*<script src="\/lang\.js"><\/script>/, path);
    assert.ok(view.includes('<link rel="stylesheet" href="/ui/blasto-ui.css">\n  <link rel="stylesheet" href="/styles.css">'), path);
    assert.ok(view.includes('<link rel="stylesheet" href="/lightbox.css">'), path);
    assert.ok(view.includes('<script src="/ui/blasto-ui.js" defer></script>'), path);
    assert.ok(view.includes('<script src="/lightbox.js" defer></script>'), path);
    const preferences = view.match(/<footer\b[^>]*>[\s\S]*?<div class="footer-preferences">([\s\S]*?)<\/footer>/)?.[1];
    assert.ok(preferences, path);
    assert.equal(view.match(/data-blasto-theme-control/g)?.length, 1, path);
    assert.equal(view.match(/<a lang=/g)?.length, 1, path);
    assert.ok(preferences.includes('data-blasto-theme-control role="group" aria-label="' + (lang === "en" ? "Theme" : "Tema") + '" hidden>'), path);
    assert.ok(preferences.includes('<small data-blasto-theme-current></small>'), path);
    assert.ok(preferences.includes(lang === "en" ? '<a lang="es" href="/es' + path + '">Español</a>' :
      '<a lang="en" href="' + path + '">English</a>'), path);
    assert.deepEqual([...preferences.matchAll(/data-blasto-theme-value="(\w+)">([^<]+)</g)].map(m => m.slice(1)),
      lang === "en" ? [["system","System"],["light","Light"],["dark","Dark"]] :
        [["system","Sistema"],["light","Claro"],["dark","Oscuro"]], path);
    for (const [code, prefix] of [["en", ""], ["es", "/es"]]) {
      if (path !== "/404.html") {
        assert.ok(view.includes('<link rel="alternate" hreflang="' + code + '" href="' + origin + prefix + path + '">'), path);
      }
    }
    if (path !== "/404.html") {
      assert.ok(view.includes('<link rel="canonical" href="' + origin + (lang === "es" ? "/es" : "") + path + '">'), path);
    }
  }
  for (const link of paths) assert.ok(spanish.includes('<a href="/es' + link + '"'), path + " missing /es" + link);
  // Blasto is free. Signup, trials, billing and the waitlist have no page, form or link any more.
  assert.ok(!html.has("/signup/") && !html.has("/trial/"));
  assert.doesNotMatch(page + spanish, /\/signup\/|\/trial\/|#waitlist|\/api\/(?:v1\/waitlist|waitlist|billing|signup)|turnstile|admin\.blasto\.dev|downloads\.blasto\.dev|stripe\.com/i, path);
  // No analytics or other third-party scripts, frames, styles or images.
  for (const [, source] of (page + spanish).matchAll(/<(?:script|link rel="(?:stylesheet|preload)"|img|iframe|source|track|video)\b[^>]*?\s(?:src|href|poster)="([^"]+)"/g)) {
    const { origin: host } = new URL(source, origin);
    assert.ok([origin, "https://videos.blasto.dev"].includes(host), path + " loads " + source);
  }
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
  const banner = page.match(/<header class="wrap">([\s\S]*?)<\/header>/)?.[1] ?? "";
  const header = banner.match(/<nav aria-label="Main">([\s\S]*?)<\/nav>/)?.[1] ?? "";
  const footer = page.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? "";
  for (const link of paths) {
    // The wordmark is the header's home link. The menu holds every other page.
    // The language guide stays on the Blasto Language page and in the footer.
    const inHeader = link === "/blasto/guide/" ? !header.includes('href="/blasto/guide/"')
      : link === "/" ? banner.includes('<a class="wordmark" href="/">') : header.includes('href="' + link + '"');
    assert.ok(inHeader && footer.includes('href="' + link + '"'), path + " missing " + link);
  }
  assert.doesNotMatch(header, /href="\/#command-center"|href="\/blasto\/guide\/"/, path);
  assert.doesNotMatch(footer, /href="\/#command-center"/, path);
  assert.ok(footer.includes("Blasto Inc"), path);
  const spanishMenu = spanish.match(/<nav aria-label="Principal">([\s\S]*?)<\/nav>/)?.[1] ?? "";
  for (const [menu, top, products] of [
    [header, ["Products", "Pricing", "Videos", "Blog", "Updates"], ["Vibe", "Bots", "Pulse", "Core", "Node", "Forge", "Blasto OS (coming soon)", "Blasto Language"]],
    [spanishMenu, ["Productos", "Precios", "Vídeos", "Blog", "Novedades"], ["Vibe", "Bots", "Pulse", "Core", "Node", "Forge", "Blasto OS (próximamente)", "Lenguaje Blasto"]],
  ]) {
    const labels = html => [...html.matchAll(/<(?:a|button)\b[^>]*>([^<]+)/g)].map(match => match[1]);
    const panel = menu.match(/<div class="nav-panel" id="nav-products">([\s\S]*?)<\/div>/)?.[0] ?? "";
    assert.deepEqual(labels(panel), products, path);
    assert.deepEqual(labels(menu.replace(panel, "")), top, path);
  }
  const productPage = /^\/(?:vibe|bots|pulse|core|node|app-forge|os|blasto|blasto\/guide)\/$/.test(path);
  assert.ok(header.includes('<button type="button" aria-expanded="false" aria-haspopup="true" aria-controls="nav-products"' +
    (productPage ? ' aria-current="true">' : ">")), path);
  assert.equal(page.split('<script src="/nav.js" defer></script>').length, 2, path);
  for (const [, href] of (english + spanish).matchAll(/\s(?:href|src|poster)="([^"]+)"/gi)) {
    const url = new URL(href, origin + path);
    if (url.origin !== origin || url.pathname === "/api/greeting") continue;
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
const intakePath = "/blasto/intake/";
const snippets = page => [...page.matchAll(/<pre id="(code-[\w-]+)" tabindex="0">([\s\S]*?)<\/pre>/g)].map(m => m.slice(1));
assert.ok(readFileSync(join(assets, "llms.txt"), "utf8").includes(origin + intakePath));
for (const lang of ["en", "es"]) {
  const prefix = lang === "es" ? "/es" : "";
  const url = origin + prefix + intakePath;
  const response = await localizedAsset(new Request(url), {
    fetch(request) {
      assert.equal(request.url, origin + intakePath);
      return new Response(html.get(intakePath), { headers: { "Content-Type": "text/html" } });
    },
  });
  const page = await response.text();
  assert.equal(response.status, 200);
  assert.ok(page.includes('<link rel="canonical" href="' + url + '">'));
  assert.doesNotMatch(page, /\u2014/u);
  const catalog = JSON.parse(readFileSync(join(root, "i18n/locales", lang + ".json"), "utf8"));
  for (const [key, text] of Object.entries(catalog)) {
    if (key.startsWith("intake.")) assert.ok(page.includes(text), key);
  }
  const body = page.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  for (const path of ["/blasto/", "/blasto/guide/"]) {
    assert.ok(body.includes('href="' + prefix + path + '"'));
    assert.ok(localizedPage(mainContent(path), path, lang).includes('href="' + prefix + intakePath + '">' + catalog["intake.link"]));
  }
  for (const repo of ["blasto", "bugs", "integrations"]) {
    assert.ok(body.includes("<code>blastoinc/" + repo + "</code>"));
    assert.ok(body.includes('href="https://github.com/blastoinc"'));
    assert.doesNotMatch(body, new RegExp('href="https://github\\.com/blastoinc/' + repo + '"'));
  }
  for (const text of ["scripts/oss_runner.mjs", "--issue", "--input", "--dry-run", "--force", "--open-pr",
    "--agent-cmd", "--verify-cmd", "BLASTO_AGENT_CMD", "BLASTO_VERIFY_CMD", "uses: blastoinc/bugs@main",
    "${{ secrets.AGENT_TOKEN }}", "agent-cmd:", "verify-cmd:", "open-pr:", "BLASTO_RECEIVER_URL",
    "BLASTO_RECEIVER_TOKEN", "POST /api/intake/alerts", "POST /api/intake/bugs", "POST /api/intake/feature-requests"]) {
    assert.ok(body.includes(text), text);
  }
  assert.deepEqual(snippets(body), snippets(html.get(intakePath)));
  for (const [id] of snippets(body)) assert.ok(body.includes('data-copy="' + id + '"'));
}
const deployment = JSON.parse(readFileSync(join(root, "spec/deployment.blastospec"), "utf8"));
assert.equal(deployment.version, 13);
assert.equal(JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8")).upload_source_maps, false);
// Product pages say what Blasto does for customers, not how the platform is built.
const platformTerm = new RegExp("(?<![\\p{L}\\p{N}])(?:" + deployment.platform_terms.map(term => term.replaceAll(".", "\\.")).join("|") +
  ")(?![\\p{L}\\p{N}])", "iu");
for (const [term, clean] of [["Install Docker Desktop first", "Install Blasto"], ["R2, S3 or GCS", "Three steps"], ["skip with --no-worker", "AI Worker Mode"]]) {
  assert.match(term, platformTerm);
  assert.doesNotMatch(clean, platformTerm);
}
const installNote = /<section class="product">\s*<h2>(?:Install Blasto your way|Instale Blasto a su manera)<\/h2>\s*<p>([^<]+)<\/p>\s*<div class="actions"><a class="btn btn-secondary" href="((?:\/es)?\/download\/#install)">[^<]+<\/a><\/div>\s*<\/section>/g;
// Docker and Cloudflare appear only where people choose how to install.
const installTerm = new RegExp("(?<![\\p{L}\\p{N}])(?:" + deployment.install_terms.join("|") + ")(?![\\p{L}\\p{N}])", "giu");
const storageNote = /<section class="product">\s*<h2>(?:Keep files on your computer|Archivos en su equipo)<\/h2>\s*<p>([^<]+)<\/p>\s*<\/section>/g;
for (const path of new Set([...deployment.products, ...deployment.note, ...deployment.storage, "/cloudflare/"])) {
  const content = mainContent(path);
  for (const [lang, view] of [["en", content], ["es", localizedPage(content, path, "es")]]) {
    const text = view.replace(/<svg\b[\s\S]*?<\/svg>/g, "");
    const rest = text.replace(installNote, "");
    assert.doesNotMatch(deployment.install.includes(path) ? rest.replace(installTerm, "") : rest, platformTerm, path + " " + lang);
    const notes = [...text.matchAll(installNote)].map(match => match.slice(1));
    assert.deepEqual(notes, !deployment.note.includes(path) ? [] : [lang === "en"
      ? ["Blasto is free. Use the installer app, run it with Docker or put it in your own Cloudflare account.", "/download/#install"]
      : ["Blasto es gratis. Use la aplicación de instalación, ejecútelo con Docker o póngalo en su propia cuenta de Cloudflare.", "/es/download/#install"]], path + " " + lang);
    const storage = [...text.matchAll(storageNote)].map(match => match[1]);
    assert.deepEqual(storage, !deployment.storage.includes(path) ? [] : [lang === "en"
      ? "Files can stay on your own computer out of the box, or be split out across optional storage computers with automatic load balancing."
      : "Los archivos pueden permanecer en su propio equipo desde el primer uso, o repartirse entre equipos de almacenamiento opcionales con distribución automática de la carga."], path + " " + lang);
    if (path !== "/cloudflare/" && !deployment.install.includes(path)) assert.doesNotMatch(rest, /Cloudflare/i, path + " " + lang);
  }
}
for (const [path, page] of html) {
  assert.doesNotMatch(page, /id="deployment"|#deployment|href="(?:\/es)?\/command-center\//, path);
  assert.doesNotMatch(page.match(/<footer\b[\s\S]*?<\/footer>/)[0], /\/cloudflare\//, path);
}
// The language demo and the open-source project stay public.
assert.ok(mainContent("/blasto/").includes('href="/cloudflare/"'));
assert.ok(mainContent("/blasto/").includes('<a class="btn btn-secondary" href="/blasto/guide/">'));
assert.ok(mainContent("/cloudflare/").includes('id="greet"'));
const githubLinks = JSON.parse(readFileSync(join(root, "spec/github-links.blastospec"), "utf8"));
const githubOrg = githubLinks.github_org;
const githubDownload = /^https:\/\/github\.com\/blastoinc\/blasto\/releases\/download\/v\d+\.\d+\.\d+\/[\w.-]+$/;
const downloads = JSON.parse(readFileSync(join(root, "spec/downloads.blastospec"), "utf8"));
const downloadAddress = (app, file) => downloads.address.replace("{app}", app).replace("{file}", file);
const guides = downloads.images.apps.map(app => downloads.images.guide.replace("{app}", app));
const releaseFiles = Object.entries(downloads.apps).flatMap(([app, files]) => [...files, "SHA256SUMS", "SHA256SUMS.asc"].map(file => downloadAddress(app, file)));
function assertGithubPageLinks(text, label) {
  const page = label.replace(/^\/es\//, "/");
  for (const href of [...text.matchAll(/href="(https:\/\/github\.com\/[^"]+)"/g)].map(match => match[1])) {
    assert.ok(href === githubOrg || href === githubLinks.requests || githubDownload.test(href) ||
      (page === "/download/" && [githubLinks.installer_guide, ...guides, ...releaseFiles].includes(href)), label + " " + href);
  }
  for (const href of [...text.matchAll(/\]\((https:\/\/github\.com\/[^)]+)\)/g)].map(match => match[1])) {
    assert.equal(href, githubOrg, label + " " + href);
  }
}
assert.equal(githubOrg, "https://github.com/blastoinc");
for (const [path, page] of html) {
  assert.ok(page.includes('href="' + githubOrg + '"'), path);
  assert.ok(page.match(/<footer\b[\s\S]*?<\/footer>/)[0].includes('href="' + githubLinks.requests + '"'), path);
  assertGithubPageLinks(page, path);
  const spanishPath = path === "/404.html" ? "/es/404.html" : "/es" + path;
  assertGithubPageLinks(localizedPage(page, path, "es"), spanishPath);
}
assertGithubPageLinks(readFileSync(join(assets, "llms.txt"), "utf8"), "/llms.txt");
assertGithubPageLinks(readFileSync(join(assets, "blasto/guide.md"), "utf8"), "/blasto/guide.md");
assert.ok(readFileSync(join(assets, "llms.txt"), "utf8").includes("](" + githubOrg + ")"));
assert.ok(readFileSync(join(assets, "blasto/guide.md"), "utf8").includes("](" + githubOrg + ")"));

// The download page shows only released apps. The preview shows every app, so its links are checked early.
const preview = execFileSync(compiler, ["run", "download.blasto", "--", "preview"], { cwd: root, encoding: "utf8" })
  .match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
const downloadLinks = page => [...page.matchAll(/href="(https:\/\/github\.com\/blastoinc\/[\w-]+\/releases\/latest\/download\/[^"]+)"/g)].map(match => match[1]);
const expectedLinks = apps => apps.flatMap(app => [...downloads.apps[app], "SHA256SUMS", "SHA256SUMS.asc"]
  .map(file => downloadAddress(app, file))).sort();
assert.deepEqual(downloadLinks(preview).sort(), expectedLinks(Object.keys(downloads.apps)));
assert.deepEqual(downloadLinks(mainContent("/download/")).sort(), expectedLinks(downloads.released));
for (const view of [preview, spanishPage(preview)]) {
  assert.doesNotMatch(view.replace(installTerm, ""), platformTerm);
  assert.equal(view.match(/<code>([0-9A-F ]+)<\/code>/)[1].replaceAll(" ", ""), downloads.release_key.fingerprint);
}
for (const [key, text] of Object.entries(JSON.parse(readFileSync(join(root, "i18n/locales/es.json"), "utf8")))) {
  if (key.startsWith("download.") && !/^download\.(?:button|meta|summary|soon\.)/.test(key)) assert.ok(spanishPage(preview).includes(text), key);
}
for (const [path, page] of html) {
  assert.ok(page.match(/<footer\b[\s\S]*?<\/footer>/)[0].includes('href="/download/"'), path);
}
// Three ways to install, for people who are not developers first.
for (const [lang, view] of [["en", mainContent("/download/")], ["es", localizedPage(mainContent("/download/"), "/download/", "es")]]) {
  const titles = [...view.matchAll(/<h3>([^<]+)<\/h3>/g)].map(match => match[1]);
  assert.deepEqual(titles, lang === "en" ? ["Installer app", "Docker", "Cloudflare"] : ["Aplicación de instalación", "Docker", "Cloudflare"]);
  assert.ok(view.includes('id="install"') && view.indexOf('id="install"') < view.indexOf('id="apps"'));
  for (const [index, app] of downloads.images.apps.entries()) {
    assert.ok(view.includes('href="' + guides[index] + '"') && view.includes("<code>" + downloads.images.registry + "/" + app + "</code>"), app);
  }
  assert.equal(view.includes('href="#stack-installer"'), downloads.released.includes("stack-installer"), lang);
  assert.ok(view.includes('href="/updates/feed.xml"') && view.includes('href="' + githubLinks.requests + '"'), lang);
}
// The main button on every product page leads to the free downloads.
for (const path of ["/", "/pulse/", "/vibe/", "/bots/", "/core/", "/node/", "/app-forge/", "/pricing/", "/videos/"]) {
  assert.match(mainContent(path), /<a class="btn btn-(?:primary|secondary)" href="\/download\/">Download free<\/a>/, path);
  assert.match(localizedPage(mainContent(path), path, "es"), /href="\/es\/download\/">Descargar gratis<\/a>/, path);
}
for (const [path, app] of [["/vibe/", "vibe-desktop"], ["/bots/", "bots-desktop"], ["/pulse/", "pulse-desktop"],
  ["/app-forge/", "forge-desktop"], ["/node/", "node-desktop"]]) {
  assert.equal(mainContent(path).includes('href="/download/#' + app + '"'), downloads.released.includes(app), path);
}

const coreContent = mainContent("/core/");
assert.ok(coreContent.includes('href="/node/"'));
assert.ok(coreContent.includes("<small>Works with Blasto Core</small>"));
assert.ok(spanishPage(coreContent).includes("<small>Funciona con Blasto Core</small>"));
assert.doesNotMatch(html.get("/node/"), /href="\/docs/);
const nodeContent = mainContent("/node/");
for (const href of ["/core/", "/download/", "/pricing/"]) {
  assert.ok(nodeContent.includes('href="' + href + '"'), href);
}

// Every player is click-to-play, with a poster and matching captions.
function checkVideos(page, files) {
  const players = page.match(/<video\b[\s\S]*?<\/video>/g) ?? [];
  assert.equal(players.length, files.length);
  files.forEach(({ file, query = "" }, i) => {
    assert.match(players[i], /^<video[^>]+ preload="none" controls playsinline crossorigin="anonymous" /);
    assert.doesNotMatch(players[i], /autoplay/);
    for (const text of ['poster="https://videos.blasto.dev/' + file + '.jpg"',
      '<source src="https://videos.blasto.dev/' + file + '.mp4' + query + '" type="video/mp4">',
      'href="https://videos.blasto.dev/' + file + '.mp4' + query + '"',
      '<track kind="captions" srclang="en" label="English" src="https://videos.blasto.dev/' + file + '.vtt" default>'
]) {
      assert.ok(players[i].includes(text), text);
    }
  });
}
function checkProductVideo(page, file) {
  const players = page.match(/<video\b[\s\S]*?<\/video>/g) ?? [];
  const player = players.find(item => item.includes(file + ".mp4"));
  assert.ok(player, file);
  assert.match(player, /preload="metadata"/);
  assert.match(player, /controls/);
  assert.match(player, /playsinline/);
  assert.match(player, /crossorigin="anonymous"/);
  assert.doesNotMatch(player, /autoplay/);
  for (const text of ['poster="https://videos.blasto.dev/' + file + '.jpg"',
    '<source src="https://videos.blasto.dev/' + file + '.mp4" type="video/mp4">',
    '<track kind="captions" src="https://videos.blasto.dev/' + file + '.vtt" srclang="en" label="English" default>']) {
    assert.ok(player.includes(text), text);
  }
}
const cuts = [
  { file: "blasto-inc-short-v4-20261225", hosted: true },
  { file: "blasto-inc-medium-v4-20261225", hosted: true },
  { file: "blasto-inc-long-v4-20261225", hosted: true },
  { file: "blasto-inc-extra-long-v4-20261225", hosted: true }
];
for (const [path, page] of html) {
  const english = localizedPage(page, path, "en");
  const spanish = localizedPage(page, path, "es");
  const featured = path === "/" || path === "/videos/";
  const productFilms = {
    "/vibe/": "blasto-product-vibe-v4-20261225",
    "/bots/": "blasto-product-bots-v4-20261225",
    "/pulse/": "blasto-product-pulse-v4-20261225",
    "/core/": "blasto-product-core-v4-20261225",
    "/node/": "blasto-product-node-v4-20261225"
  };
  if (featured) {
    for (const view of [english, spanish]) {
      const featuredPlayer = (view.match(/<video\b[\s\S]*?<\/video>/g) ?? [])[0] ?? "";
      checkVideos(featuredPlayer, [cuts[0]]);
    }
  } else if (productFilms[path]) {
    assert.equal((english.match(/<video\b/g) ?? []).length, 1, path);
    checkProductVideo(english, productFilms[path]);
    checkProductVideo(spanish, productFilms[path]);
    assert.ok(english.includes('href="/videos/"'), path);
    assert.ok(spanish.includes('href="/es/videos/"'), path);
  } else {
    checkVideos(english, []);
    checkVideos(spanish, []);
  }
  if (path === "/") {
    checkProductVideo(english, "blasto-product-command-center-v4-20261225");
    checkProductVideo(spanish, "blasto-product-command-center-v4-20261225");
    assert.ok(english.includes('id="command-center"'));
    assert.ok(english.includes('href="/videos/"'));
    assert.ok(spanish.includes('href="/es/videos/"'));
  }
  if (!featured) continue;
  assert.match(english, /role="tablist"/);
  assert.equal((english.match(/role="tab"/g) ?? []).length, 4);
  for (const cut of cuts) {
    const file = cut.file;
    const poster = cut.hosted ? "https://videos.blasto.dev/" + file + ".jpg" : "/videos/" + file + ".jpg";
    const captions = cut.hosted ? "https://videos.blasto.dev/" + file + ".vtt" : "/videos/" + file + ".vtt";
    for (const view of [english, spanish]) {
      const src = 'data-src="https://videos.blasto.dev/' + file + '.mp4' + (cut.query || "") + '"';
      assert.equal(view.split(src).length - 1, path === "/videos/" ? 2 : 1, path + " " + file);
      assert.ok(view.includes('data-poster="' + poster + '"'), path + " " + poster);
      assert.ok(view.includes('data-captions="' + captions + '"'), path + " " + captions);
    }
    if (cut.hosted) continue;
    assert.ok(statSync(join(assets, "videos/" + file + ".jpg"), { throwIfNoEntry: false })?.isFile(), file + ".jpg");
    assert.ok(statSync(join(assets, "videos/" + file + ".vtt"), { throwIfNoEntry: false })?.isFile(), file + ".vtt");
  }
  assert.doesNotMatch(english + spanish, /blasto-inc-(?:long|extra-long)-v2-20261223/, path);
  assert.ok(english.includes('src="/videos.js"'), path);
  assert.doesNotMatch(english + spanish, /\u2014/u, path);
}
const filmScript = readFileSync(join(root, "public/videos.js"), "utf8");
for (const text of ['history.replaceState(null, "", "#" + slug)', "hashchange", "prefers-reduced-motion",
  'pitch: "short"', 'overview: "medium"', 'walkthrough: "long"', '"deep-dive": "extra-long"',
  "scrollIntoView", "homePage()"]) {
  assert.ok(filmScript.includes(text), text);
}
assert.doesNotMatch(filmScript, /\u2014/u);

function filmHarness({ pathname = "/", hash = "", reduceMotion = false, chapters = false } = {}) {
  const listeners = [];
  const location = { pathname, hash };
  const history = { replaceState(_state, _title, url) { location.hash = url; } };
  const tabs = ["short", "medium", "long", "extra-long"].map((id, index) => {
    const attrs = { "aria-selected": index === 0 ? "true" : "false" };
    const handlers = {};
    return {
      id: "tab-" + id,
      dataset: {
        video: id,
        src: "https://videos.blasto.dev/" + id + ".mp4",
        poster: "/posters/" + id + ".jpg",
        captions: (id === "long" || id === "extra-long" ? "https://videos.blasto.dev/" : "/videos/") + id + ".vtt"
      },
      tabIndex: index === 0 ? 0 : -1,
      textContent: id,
      getAttribute: name => attrs[name] ?? null,
      setAttribute: (name, value) => { attrs[name] = String(value); },
      addEventListener: (type, fn) => { handlers[type] = fn; },
      focus() {},
      keydown(key) { handlers.keydown({ key, preventDefault() {} }); },
      click() { handlers.click(); }
    };
  });
  const replaceTrack = next => { track = next; next.replaceWith = replaceTrack; };
  let track = { srclang: "en", label: "English", replaceWith: replaceTrack };
  const source = { src: "https://videos.blasto.dev/short.mp4" };
  const player = {
    paused: true, ended: false, currentTime: 0, loaded: 0, plays: [],
    pause() { this.paused = true; },
    load() { this.loaded++; this.currentSrc = source.src; this.currentTime = 0; },
    play() {
      this.paused = false;
      this.plays.push([this.currentSrc, this.currentTime]);
      return Promise.resolve();
    },
    setAttribute(name, value) { player[name] = value; },
    querySelector: sel => sel === "source" ? source : track
  };
  const chapterBox = chapters ? {
    hidden: true,
    addEventListener(type, handler) { this[type] = handler; }
  } : null;
  const library = {
    scrolled: null,
    querySelector(sel) {
      if (sel === "video") return player;
      if (sel === ".film-chapters") return chapterBox;
      if (sel === "#film-panel") return { setAttribute() {} };
      return null;
    },
    querySelectorAll: () => tabs,
    scrollIntoView(opts) { library.scrolled = opts; }
  };
  vm.runInNewContext(filmScript, {
    document: {
      querySelector: sel => sel === ".film-library" ? library : null,
      createElement: () => ({})
    },
    window: {
      matchMedia: () => ({ matches: reduceMotion }),
      addEventListener: (_type, fn) => listeners.push(fn)
    },
    location, history, decodeURIComponent
  });
  return {
    tabs, player, source, location, library, chapterBox,
    track: () => track,
    hashchange(next) { location.hash = next; for (const fn of listeners) fn(); }
  };
}

{
  const pitch = filmHarness({ hash: "#Pitch" });
  assert.equal(pitch.tabs[0].getAttribute("aria-selected"), "true");
  assert.equal(pitch.location.hash, "#short");
  assert.equal(pitch.library.scrolled.behavior, "smooth");
  const overview = filmHarness({ pathname: "/es/", hash: "#overview", reduceMotion: true });
  assert.equal(overview.tabs[1].getAttribute("aria-selected"), "true");
  assert.equal(overview.source.src, "https://videos.blasto.dev/medium.mp4");
  assert.equal(overview.track().src, "/videos/medium.vtt");
  assert.equal(overview.player.paused, true);
  assert.equal(overview.player.poster, "/posters/medium.jpg");
  assert.equal(overview.location.hash, "#medium");
  assert.equal(overview.library.scrolled.behavior, "auto");
  const walkthrough = filmHarness({ pathname: "/videos/", hash: "#WALKTHROUGH" });
  assert.equal(walkthrough.tabs[2].getAttribute("aria-selected"), "true");
  assert.equal(walkthrough.track().src, "https://videos.blasto.dev/long.vtt");
  assert.equal(walkthrough.location.hash, "#long");
  assert.equal(walkthrough.library.scrolled, null);
  const deep = filmHarness({ pathname: "/es/videos/", hash: "#deep-dive", chapters: true });
  assert.equal(deep.tabs[3].getAttribute("aria-selected"), "true");
  assert.equal(deep.chapterBox.hidden, false);
  assert.equal(deep.location.hash, "#extra-long");
  deep.chapterBox.click({ target: { closest: () => ({ dataset: { start: "80" } }) } });
  assert.deepEqual(deep.player.plays, [[deep.source.src, 80]]);
  const click = filmHarness();
  click.tabs[3].click();
  assert.equal(click.location.hash, "#extra-long");
  assert.equal(click.source.src, "https://videos.blasto.dev/extra-long.mp4");
  assert.deepEqual(click.player.plays, [[click.source.src, 0]]);
  click.player.currentTime = 42;
  click.tabs[3].click();
  assert.equal(click.player.loaded, 1);
  assert.equal(click.player.currentTime, 42);
  click.hashchange("#short");
  assert.deepEqual(click.player.plays[1], [click.tabs[0].dataset.src, 0]);
  assert.equal(click.tabs[0].getAttribute("aria-selected"), "true");
  assert.equal(click.library.scrolled.behavior, "smooth");
  click.player.pause();
  click.tabs[0].keydown("ArrowRight");
  assert.deepEqual(click.player.plays[2], [click.tabs[1].dataset.src, 0]);
  const other = filmHarness({ hash: "#vision" });
  assert.equal(other.tabs[0].getAttribute("aria-selected"), "true");
  assert.equal(other.location.hash, "#vision");
  assert.equal(other.library.scrolled, null);
}
assert.ok(html.get("/").indexOf("<video") < html.get("/").indexOf("<h1>"), "The promo leads the homepage");
assert.ok(html.get("/").indexOf('class="btn btn-primary" href="/download/"') > html.get("/").indexOf("<video"), "The download button follows the homepage player");
const videosPage = html.get("/videos/");
for (const path of ["/", "/videos/"]) {
  assert.ok(mainContent(path).includes("These videos were made before Blasto became free."), path);
  assert.ok(spanishPage(mainContent(path)).includes("Estos vídeos se hicieron antes de que Blasto fuera gratis."), path);
}
assert.ok(!videosPage.includes("blasto-product-admin"));
assert.equal((videosPage.match(/data-start="/g) ?? []).length, 8);
for (const start of ["0", "80", "183", "290", "386", "472", "560", "670"]) {
  assert.ok(videosPage.includes('data-start="' + start + '"'), start);
}
assert.equal((videosPage.match(/class="film-card"/g) ?? []).length, 10);
assert.ok(videosPage.includes('id="film-search"'));
assert.ok(videosPage.includes('id="film-modal"'));
assert.ok(videosPage.includes('id="film-modal-player"'));
for (const topic of ["all", "start", "build", "operations", "infra"]) {
  assert.ok(videosPage.includes('data-topic="' + topic + '"'), topic);
}
for (const file of [
  "blasto-product-vibe-v4-20261225", "blasto-product-bots-v4-20261225", "blasto-product-pulse-v4-20261225",
  "blasto-product-command-center-v4-20261225", "blasto-product-core-v4-20261225",
  "blasto-product-node-v4-20261225"
]) {
  assert.ok(videosPage.includes("https://videos.blasto.dev/" + file + ".mp4"), file);
  assert.ok(videosPage.includes("https://videos.blasto.dev/" + file + ".jpg"), file);
  assert.ok(videosPage.includes("https://videos.blasto.dev/" + file + ".vtt"), file);
}
const lightboxScript = readFileSync(join(root, "public/lightbox.js"), "utf8");
for (const text of ["lightbox-ready", "Escape", "prefers-reduced-motion", "aria-modal", "lightbox.zoomIn", "View larger image"]) {
  assert.ok(lightboxScript.includes(text), text);
}
const catalogScript = readFileSync(join(root, "public/videos.js"), "utf8");
for (const text of ["film-catalog", "film-search", "showModal", "crossorigin", "srclang"]) {
  assert.ok(catalogScript.includes(text), text);
}
assert.doesNotMatch(localizedPage(videosPage, "/videos/", "es"), /\u2014/u);
assert.ok(localizedPage(videosPage, "/videos/", "es").includes("Recorridos"));
assert.ok(localizedPage(videosPage, "/videos/", "es").includes("Empiece aquí"));

for (const lang of ["en", "es"]) {
  const prefix = lang === "es" ? "/es" : "";
  const forge = localizedPage(mainContent("/app-forge/"), "/app-forge/", lang);
  for (const term of ["/blasto-forge-desktop.png", "Blasto Core", "Windows x64", "Linux x64", "SHA-256",
    'href="' + prefix + '/download/"', 'href="' + prefix + '/core/"',
    ...(lang === "es" ? ["Blasto Forge", "herramienta de línea de comandos", "vista previa del proyecto en directo", "firma de código", "Inicie sesión con Blasto Core"]
      : ["Blasto Forge", "CLI tool", "live project preview", "code signing", "Sign in with Blasto Core", "Mac Apple silicon"])]) {
    assert.ok(forge.includes(term), term);
  }
  assert.match(forge, /<img src="\/blasto-forge-desktop\.png" width="802" height="562" alt="[^"]+"/);
  assert.doesNotMatch(forge, /Quick|\u2014/u);
  const os = localizedPage(mainContent("/os/"), "/os/", lang);
  for (const term of ["Debian 13 (Trixie)", "Btrfs", "LXQt", "256 MiB", "768 MiB", "3 GiB", "6 GiB",
    "https://github.com/blastoinc", 'href="' + prefix + '/updates/"',
    ...(lang === "es" ? ["Blasto OS. Próximamente.", "objetivos de diseño", "sin telemetría", "kernel anterior"]
      : ["Blasto OS. Coming soon.", "design targets", "no telemetry", "previous known-good kernel"])]) {
    assert.ok(os.includes(term), term);
  }
  assert.doesNotMatch(os, /download|descarg|ubuntu/i);
  const pricing = localizedPage(mainContent("/pricing/"), "/pricing/", lang);
  for (const term of ['href="' + prefix + '/download/"',
    ...(lang === "es" ? ["Blasto es gratis.", "Para equipos de cualquier tamaño.", "No hay una versión de pago.", "con la licencia MIT", "Un proveedor de IA", "en su cuenta de Cloudflare", "una base de datos alojada", "Sin seguimiento"]
      : ["Blasto is free.", "For teams of every size.", "There is no paid version.", "under the MIT license", "An AI provider", "in your Cloudflare account", "a hosted database", "No tracking"])]) {
    assert.ok(pricing.includes(term), term);
  }
  assert.doesNotMatch(pricing, /\d+ ?%|[$€]\s*\d|annual|anual|monthly|mensual|invoice|factura|enterprise|open.source|código abierto|\u2014/iu);
}

// Keep discovery, building, operations and the upcoming OS in order.
for (const [lang, page] of [["en", mainContent("/")], ["es", localizedPage(mainContent("/"), "/", "es")]]) {
  assert.ok(page.includes(lang === "es" ? "La visión de Blasto" : "The Blasto vision"));
  assert.ok(page.includes('href="/blasto-vision.pdf"'));
  const cards = [...page.matchAll(/<a class="product" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(cards.slice(0, 10), ["/pulse/", "/blasto/#site-spec", "/blasto/", "/vibe/", "/bots/", "/#command-center", "/core/", "/node/", "/app-forge/", "/os/"].map(link => (lang === "es" ? "/es" : "") + link));
  const shots = [...page.matchAll(/<img src="\/screenshots\/(\d\d)-[\w-]+-(en|es)\.webp" width="\d+" height="\d+" loading="lazy" alt="[^"]+">/g)];
  assert.deepEqual(shots.map(match => match[1]), ["01", "03", "04", "07", "08", "02", "05", "06", "12", "13", "17", "19"]);
  assert.ok(shots.every(match => match[2] === lang), lang);
  assert.ok(page.indexOf("<video") < shots[0].index && shots[2].index < page.indexOf('id="projects"'));
}
for (const suffix of ["", "-es"]) {
  // Customers connect Blasto Node through the browser, never with a token.
  assert.doesNotMatch(readFileSync(join(root, "public/videos/blasto-node" + suffix + "-20261222.vtt"), "utf8"), /\btokens?\b/i);
}

console.log("Checked " + html.size + " pages and their internal links.");

// The browser may load only this site's own code and the videos. The privacy text on /pricing/ relies on it.
const policy = readFileSync(join(assets, "_headers"), "utf8").match(/^\/\*\n\s+Content-Security-Policy: (.+)$/m)[1];
for (const rule of ["default-src 'none'", "script-src 'self'", "connect-src 'self'"]) assert.ok(policy.split("; ").includes(rule), rule);
assert.deepEqual([...new Set(policy.match(/https?:\/\/[^\s;]+/g))], ["https://videos.blasto.dev"]);
assert.ok(!policy.includes("frame-src"));
assert.ok(mainContent("/pricing/").includes("no analytics, no tracking cookies and no scripts from other companies"));
assert.ok(mainContent("/contact/").includes('class="btn btn-primary" href="' + githubLinks.requests + '"'));
assert.doesNotMatch(mainContent("/contact/"), /<form\b|<input\b/);
