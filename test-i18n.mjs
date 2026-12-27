import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { DEFAULT_LANGUAGE, INTL_LOCALES, SUPPORTED_LANGUAGES, atTimeWord, languageFromAcceptLanguage,
  normalizeLanguage, requestLanguage } from "./i18n/languages.mjs";
import * as browserLanguages from "./i18n/browser-languages.mjs";
import { formatPublicationTimes, formatDate, formatTime, formatDateTime, formatRelativeTime } from "./i18n/datetime.mjs";
import { localizedAsset, localizedPage, spanishPage } from "./i18n/site.mjs";
import { prepareUpdates } from "./updates.mjs";
import { copy as signup } from "./public/signup/signup.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const spec = JSON.parse(read("spec/i18n.blastospec"));
assert.equal(spec.version, 6);
assert.deepEqual(SUPPORTED_LANGUAGES, ["en", "es"]);
assert.deepEqual(INTL_LOCALES, { en: "en-US", es: "es-ES" });
assert.equal(DEFAULT_LANGUAGE, "en");
assert.deepEqual(spec.supported_languages, SUPPORTED_LANGUAGES);
assert.deepEqual(spec.intl_locales, INTL_LOCALES);
assert.equal(spec.default_language, DEFAULT_LANGUAGE);
const [en, es] = SUPPORTED_LANGUAGES.map(lang => JSON.parse(read("i18n/locales/" + lang + ".json")));
assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
const placeholders = text => (text.match(/{{\s*[\w.]+\s*}}|{\s*[\w.]+\s*}/g) ?? []).sort();
for (const key of Object.keys(en)) {
  for (const catalog of [en, es]) {
    assert.ok(catalog[key].trim(), key);
    assert.doesNotMatch(catalog[key], /\u2014/u, key);
  }
  assert.deepEqual(placeholders(en[key]), placeholders(es[key]), key);
}
assert.equal(new Set(Object.values(en)).size, Object.keys(en).length, "Ambiguous Blasto fallback text");

// Check localized values only. JS word boundaries miss accented letters such as the ú in tú.
const words = list => list.trim().split(/\s+/).join("|");
const informal = words(`
  tú tu tus ti contigo tuyo tuya tuyos tuyas te puedes quieres tienes decides necesitas debes sabes haces
  eliges cambias cambiáis digas puedas quieras tengas hagas necesites incluyas suscribes pagas dices das
  guardas compartes introduces organizas solicitas asignas cambies olvidas apruebas compilas podrás podrías
  deberías mostrarías conservarías volvieras inténtalo pruébalo únete mantén registrarte modifícala desarróllala compárala
`);
// Many commands double as third-person verbs. Look for them at clause or heading openings.
const commands = words(`
  empieza crea elige configura contacta instala abre selecciona escribe haz pon revisa guarda pulsa usa
  vuelve lee descubre conoce conecta activa cambia añade agrega envía ejecuta conserva toma observa termina
  ahorra inicia identifica lanza compara sigue convierte opera pide impulsa distribuye compila encuentra
  interpreta aclara responde planifica separa publica trabaja gestiona asigna recupera sincroniza incorpora
  solicita evalúa lleva incluye explora ofrece reanuda actualiza corrige alterna muestra pregunta
  imagina detecta coloca permite
`);
const endWord = String.raw`(?![\p{L}\p{N}_])`;
const informalWord = new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${informal})${endWord}`, "iu");
// Require context for ambiguous nouns ("Prueba activa", "Descarga completada") and verbs.
const withObject = /(?:prueba|descarga|consulta)\s+(?:el|la|los|las|un|una|al|a|este|esta|su|sus|Blasto|nuevas|y)/;
const contextual = /llama\s+a|espera\s+a que|comprueba\s+(?:con|el|la)/;
const command = new RegExp(String.raw`(?:^|[.!?¡,·/:])\s*(?:${commands}|${withObject.source}|${contextual.source})${endWord}`, "iu");
function checkSpanish(key, text) {
  const value = text.normalize("NFC");
  assert.doesNotMatch(value, informalWord, key + " must use usted");
  // These verbs describe the language and the operating system in the third person.
  const instructions = value.replace("El lenguaje Blasto, de código abierto, crea", "El lenguaje Blasto crea")
    .replace("(APT, dpkg, systemd) y sus actualizaciones, usa", "(APT, dpkg, systemd) y sus actualizaciones y usa");
  assert.doesNotMatch(instructions, command, key + " must use formal commands");
  assert.doesNotMatch(value, /[\u2013\u2014]/u, key + " contains an em dash");
  // The object of "Try" is in a separate <strong> element.
  if (key === "language.tryExample") assert.doesNotMatch(value, /^prueba$/iu, key);
}
for (const [key, value] of Object.entries(es)) checkSpanish(key, value);
checkSpanish("atTimeWord.es", atTimeWord.es);

// Keep the vendored browser helper's localized defaults aligned with the site.
const sharedStrings = read("public/ui/blasto-ui.js").split("var STRINGS = {")[1].split("var overrides")[0];
for (const [lang, catalog] of [["en", en], ["es", es]]) {
  const group = sharedStrings.split(lang + ": {")[1].split("\n    }")[0];
  const entries = [...group.matchAll(/(\w+): "([^"]+)"/g)];
  assert.ok(entries.length > 0, lang);
  for (const [, key, value] of entries) assert.equal(catalog[key], value, "Blasto UI " + lang + " " + key);
}

// The app menu descriptions in the kit match the catalogs too.
const appCatalog = read("public/ui/blasto-ui.js").split("var APP_CATALOG = {")[1].split("\n  };")[0];
const appDescriptions = [...appCatalog.matchAll(/"?([\w-]+)"?: \{\s+name: .*\n\s+en: "([^"]+)", es: "([^"]+)"/g)];
assert.equal(appDescriptions.length, 6, "Blasto UI app descriptions");
for (const [, id, english, spanish] of appDescriptions) {
  assert.equal(en["switcher." + id], english, "Blasto UI en " + id);
  assert.equal(es["switcher." + id], spanish, "Blasto UI es " + id);
}

// The image viewer keeps the same English and Spanish labels as the catalogs.
const lightboxStrings = read("public/lightbox.js").split("var STRINGS = {")[1].split("function lang")[0];
for (const [lang, catalog] of [["en", en], ["es", es]]) {
  const group = lightboxStrings.split(lang + ": {")[1].split("\n    }")[0];
  const entries = [...group.matchAll(/"?([\w.]+)"?: "([^"]+)"/g)];
  assert.ok(entries.length > 0, lang);
  for (const [, key, value] of entries) assert.equal(catalog[key], value, "lightbox.js " + lang + " " + key);
}

// Signup uses different keys. The unique English fallback identifies each catalog entry.
const translations = new Map(Object.entries(en).map(([key, text]) => [text, es[key]]));
assert.deepEqual(Object.keys(signup.es).sort(), Object.keys(signup.en).sort());
for (const [key, value] of Object.entries(signup.es)) {
  checkSpanish("signup.js " + key, value);
  assert.equal(value, translations.get(signup.en[key]), "signup.js " + key);
}
// These two English fallbacks include Spanish even before the Worker translates them.
const form = read("signup-form.blasto");
assert.ok(form.includes('aria-label="' + en["signup.language"] + '"'));
assert.ok(form.includes("<noscript>" + en["signup.noscript"] + "</noscript>"));
assert.equal(en["signup.language"], es["signup.language"].split(" / ").reverse().join(" / "));
assert.equal(en["signup.noscript"], es["signup.noscript"].split(/(?<=\.) /).reverse().join(" "));

const root = new URL(".", import.meta.url);
const files = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isFile() && !entry.name.startsWith("test-")).map(entry => entry.name);
for (const dir of ["public", "i18n"]) {
  for (const file of readdirSync(new URL(dir, root), { recursive: true })) files.push(dir + "/" + file);
}
for (const file of files.filter(path => /\.(blasto|m?js|html)$/.test(path))) {
  const source = read(file);
  for (const [, label] of source.matchAll(/<[^>]+(?:lang|value)="es"[^>]*>([^<]+)/g)) checkSpanish(file, label);
  for (const [, key] of source.matchAll(/(?:\bt\(\s*|\b(?:en|es)\[)["'`](.*?)["'`]/g)) {
    assert.ok(Object.hasOwn(en, key) && Object.hasOwn(es, key), file + " references " + key);
  }
  assert.doesNotMatch(source, /(?:toLocale(?:Date|Time)?String|Intl\.DateTimeFormat)\s*\(\s*["'`]en(?:-[a-z]+)?["'`]/i, file);
  // After a build, generated HTML already contains localized clock times.
  const unformatted = file.endsWith(".html") ? source.replace(/<time datetime="(\d{2}:\d{2})">([^<]*)<\/time>/g,
    (_, time, label) => {
      assert.equal(label, formatTime(time, "en"), file);
      return "";
    }) : source;
  assert.doesNotMatch(unformatted, /\b\d{1,2}:\d{2}\s*[ap]m\b/i, file);
  assert.doesNotMatch(source, /["'`](?:Sun|Mon)(?:day)?["'`]\s*,\s*["'`](?:Mon|Tue)(?:day|sday)?["'`]/i, file);
  assert.doesNotMatch(source, /["'`]Jan(?:uary)?["'`]\s*,\s*["'`]Feb(?:ruary)?["'`]/i, file);
}

// Every translatable text node and card argument on the product pages must
// resolve, even when a contributor changes the English fallback in Blasto.
const known = new Set(Object.values(en));
for (const file of ["home", "pulse", "vibe", "bots", "core", "node", "app-forge", "os", "guide", "guide-layout", "intake", "pricing", "deployment", "videos", "download", "releases"]) {
  // Code stays verbatim on the Spanish pages.
  const source = read(file + ".blasto").replace(/<(code|pre)\b[^>]*>[^<]*<\/\1>/g, "");
  const check = text => {
    text = text.trim().replaceAll("&amp;", "&");
    if (!/[a-z]/i.test(text) || /^(?:Blasto(?: Inc| Pulse| Bots| Core| Vibe| Node| Complete)?|(?:Pulse|Vibe|Bots|Core|Node)(?: \+ (?:Vibe|Bots|Core))*)$/.test(text)) return;
    assert.ok(known.has(text), file + " missing translation for " + text);
  };
  for (const [, text] of source.matchAll(/>([^<`]+)</g)) check(text);
  for (const match of source.matchAll(/card\("[^"]+", "([^"]+)", "([^"]+)", "([^"]+)"\)/g)) match.slice(1).forEach(check);
  for (const match of source.matchAll(/screenshot\("[^"]+", "\d+", "\d+", "([^"]+)", "([^"]+)"\)/g)) match.slice(1).forEach(check);
  for (const match of source.matchAll(/product_film\("[^"]+", "([^"]+)", "[^"]+", "([^"]+)"\)/g)) match.slice(1).forEach(check);
  for (const match of source.matchAll(/film_card\("[^"]+", "[^"]+", "([^"]+)", "([^"]+)", "([^"]+)"/g)) match.slice(1).forEach(check);
}
for (const text of ["Video length", "58s Pitch", "2m 46s Overview", "5m 01s Walkthrough", "12m 09s Deep Dive", "Chapters",
  "The Big Picture: People and AI Teammates Across the Lifecycle",
  "Blasto Vibe: From Idea to Reviewed Software",
  "Blasto Bots: Side-by-Side AI Teammates & Live Browser Control",
  "Blasto Pulse: Finding Problems Worth Solving",
  "Command Center: Your Calm Chief of Staff",
  "Blasto Core & Blasto Node: The Engine & Your Worker Fleet",
  "Admin, Blasto Stack Installer & Flexible Hosting",
  "Platforms, Localization & How to Join",
  "See all videos", "Walkthroughs", "Start Here", "Build & Ship",
  "AI Teammates & Operations", "Infrastructure & Deployment"]) {
  assert.ok(known.has(text), "missing translation for " + text);
}
for (const item of JSON.parse(read("updates.json"))) {
  for (const field of ["title", "summary"]) assert.equal(en["updates." + item.pr + "." + field], item[field]);
}
for (const tag of ["es-MX", "ES", "es-419"]) assert.equal(normalizeLanguage(tag), "es");
assert.equal(normalizeLanguage("en-GB"), "en");
assert.equal(normalizeLanguage("de"), null);
// Browsers get their own copy because they cannot load the Worker's Wasm. Keep both the same.
for (const name of ["SUPPORTED_LANGUAGES", "DEFAULT_LANGUAGE", "INTL_LOCALES", "atTimeWord"]) {
  assert.deepEqual(browserLanguages[name], { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE, INTL_LOCALES, atTimeWord }[name], name);
}
for (const tag of ["es", " ES-mx ", "en-GB", "EN", "de", "est", "english", "es_MX", "-es", "", "\u00a0es", null, undefined, 5]) {
  assert.equal(browserLanguages.normalizeLanguage(tag), normalizeLanguage(tag), String(tag));
}
assert.equal(languageFromAcceptLanguage("fr, en;q=0.2, es-MX;q=0.9"), "es");
assert.equal(languageFromAcceptLanguage("es;q=.5,en;q=.5"), "es");
assert.equal(languageFromAcceptLanguage("es;q=0,fr,*"), null);
assert.equal(languageFromAcceptLanguage("es;q=x,en"), "en");

const day = "2024-02-29";
const stamp = "2024-02-29T16:05:00Z";
assert.equal(formatDate(day, "en"), "February 29, 2024");
assert.equal(formatDate(day, "es"), "29 de febrero de 2024");
assert.match(formatTime("16:05", "en"), /4:05\s*PM/);
assert.equal(formatTime("16:05", "es"), "16:05");
assert.match(formatDateTime(stamp, "es", { timeZone: "UTC" }), /febrero de 2024 a las 16:05/);
assert.match(formatDateTime(stamp, "en", { timeZone: "UTC" }), /2024 at 4:05\s*PM/);
assert.equal(formatRelativeTime(stamp, "es", Date.parse(stamp) + 86400000), "ayer");
const updates = JSON.stringify([{ through: "2024-03-01T04:59:59Z", topic: "A", title: "T", summary: "S", pr: 1 }]);
assert.equal(prepareUpdates(updates, "es")[0].label, formatDate(day, "es"));

// Only the waitlist API negotiates, when a request names no language.
const request = (query, cookie, accept, path = "/blog/") => new Request("https://blasto.dev" + path + query,
  { headers: { cookie, "accept-language": accept } });
assert.equal(requestLanguage(request("", "", "fr")).lang, "en");
assert.equal(requestLanguage(request("", "x=y; lang=en", "es")).lang, "en");
assert.equal(requestLanguage(request("?lang=en", "lang=es", "es")).lang, "en");
assert.equal(requestLanguage(request("?lang=xx", "", "es")).lang, "es");
const html = formatPublicationTimes(`<html lang="en" dir="ltr"><nav aria-label="Main">Home</nav>
<h1>You stay in control<br><em>of everything you build and run.</em></h1><code>Home</code>
<time datetime="${day}"></time><time datetime="19:30"></time><a>See the work on GitHub #42</a></html>`);
assert.ok(html.includes(formatDate(day, "en")));
const assets = { fetch: () => new Response(html, { headers: { "Content-Type": "text/html", ETag: "original" } }) };
const result = await localizedAsset(request("", "lang=en", "en", "/es/blog/"), assets);
assert.equal(result.headers.get("set-cookie"), null);
assert.equal(result.headers.get("etag"), null);
assert.equal(result.headers.get("content-language"), "es");
const page = await result.text();
for (const text of ['lang="es" dir="ltr"', 'aria-label="Principal">Inicio', es["home.title"], es["home.fix"],
  "<code>Home</code>", 'datetime="2024-02-29">29 de febrero de 2024', "Ver el trabajo en GitHub #42"]) assert.ok(page.includes(text), text);
assert.ok(page.includes(">19:30</time>"));
assert.equal(page, spanishPage(html));
assert.equal(spanishPage("<h3>The Last Table ↗</h3>"), "<h3>La última mesa ↗</h3>");
const help = en["signup.help"].replaceAll("&", "&amp;");
assert.ok(read("signup-success.blasto").includes(">" + help + "</p>"));
assert.equal(spanishPage("<p>" + help + "</p>"), "<p>" + es["signup.help"] + "</p>");
for (const [lang, catalog] of Object.entries({ en, es })) {
  assert.ok(!Object.keys(catalog).some(key => key === "nav.docs" || key.startsWith("docs.")));
  assert.equal(signup[lang].help, catalog["signup.help"]);
}
// The path is the language. A saved cookie or browser preference cannot change an English URL.
for (const query of ["", "?lang=en", "?lang=xx"]) {
  const english = await localizedAsset(request(query, "lang=es", "es-419"), assets);
  assert.equal(english.status, 200);
  assert.equal(english.headers.get("content-language"), "en");
  assert.equal(await english.text(), html);
}
// Old ?lang= links move to the matching path and keep the rest of the query.
const unreachable = { fetch: () => assert.fail("Redirects must not fetch an asset") };
for (const [from, to] of [
  ["/?lang=es", "/es/"], ["/vibe/?lang=es", "/es/vibe/"], ["/signup/?plan=pulse&lang=es-MX", "/es/signup/?plan=pulse"],
  ["/es/?lang=en", "/"], ["/es/vibe/?lang=en&a=1", "/vibe/?a=1"], ["/es", "/es/"], ["/es?lang=es", "/es/"], ["/es?lang=en", "/"],
]) {
  const moved = await localizedAsset(new Request("https://blasto.dev" + from), unreachable);
  assert.equal(moved.status, 302, from);
  assert.equal(moved.headers.get("location"), "https://blasto.dev" + to, from);
}
// Earlier Forge addresses move permanently. A language change stays temporary.
for (const [from, to] of ["/app-quick", "/quick-desktop", "/quick"].flatMap(old => [
  [old + "/", "/app-forge/"], [old, "/app-forge/"], [old + "/foo", "/app-forge/"], [old + "/?a=1", "/app-forge/?a=1"],
  ["/es" + old + "/", "/es/app-forge/"], ["/es" + old, "/es/app-forge/"], ["/es" + old + "/?a=1", "/es/app-forge/?a=1"],
  [old + "/?lang=en", "/app-forge/"], ["/es" + old + "/?lang=es", "/es/app-forge/"],
  [old + "/?lang=es&a=1", "/es/app-forge/?a=1"], ["/es" + old + "/?lang=en", "/app-forge/"],
])) {
  const moved = await localizedAsset(new Request("https://blasto.dev" + from), unreachable);
  assert.equal(moved.status, from.startsWith("/es/") === to.startsWith("/es/") ? 301 : 302, from);
  assert.equal(moved.headers.get("location"), "https://blasto.dev" + to, from);
}
for (const [path, lang] of [["/app-forge/", "en"], ["/es/app-forge/", "es"]]) {
  const forge = await localizedAsset(request("", "", "", path), assets);
  assert.equal(forge.status, 200, path);
  assert.equal(forge.headers.get("content-language"), lang, path);
}
// The asset host adds trailing slashes. Those redirects stay in Spanish.
for (const [from, to] of [["/es/vibe?a=1", "/es/vibe/?a=1"], ["/vibe?a=1", "/vibe/?a=1"]]) {
  const slash = await localizedAsset(new Request("https://blasto.dev" + from), { fetch(input) {
    assert.equal(new URL(input.url).pathname, "/vibe");
    return new Response(null, { status: 307, headers: { Location: "/vibe/?a=1" } });
  } });
  assert.equal(slash.status, 307);
  assert.equal(slash.headers.get("location"), to);
}
// /estimate/ is an English path, not a Spanish one.
assert.equal((await localizedAsset(request("", "", "", "/estimate/"), assets)).headers.get("content-language"), "en");

// Internal page links stay in Spanish. Files, APIs, fragments and other hosts do not move.
for (const [from, to] of [["/", "/es/"], ["/#waitlist", "/es/#waitlist"], ["/signup/?plan=vibe", "/es/signup/?plan=vibe"],
  ["/pricing/", "/es/pricing/"], ["https://blasto.dev", "https://blasto.dev/es/"], ["https://blasto.dev/blog/", "https://blasto.dev/es/blog/"]]) {
  assert.equal(localizedPage('<a class="x" href="' + from + '">', "/", "es"), '<a class="x" href="' + to + '">');
  assert.equal(localizedPage('<a class="x" href="' + from + '">', "/", "en"), '<a class="x" href="' + from + '">');
}
for (const same of ["/api/greeting", "/blasto.mp4", "/blasto-vision.pdf", "/updates/feed.xml", "/es/vibe/", "#projects", "//example.org/",
  "mailto:hi@example.org", "https://github.com/blastoinc", "https://videos.blasto.dev/other.mp4"]) {
  assert.equal(localizedPage('<a href="' + same + '">', "/", "es"), '<a href="' + same + '">');
}
for (const tag of ['<link rel="stylesheet" href="/styles.css">', '<script src="/waitlist.js"></script>', '<img src="/mark.svg">',
  '<form method="post" action="/api/v1/waitlist">']) assert.equal(localizedPage(tag, "/", "es"), tag);

const switcher = '<a lang="es" href="?lang=es">Español</a>';
assert.ok(read("navigation.blasto").includes(switcher));
assert.equal(localizedPage(switcher, "/vibe/", "en"), '<a lang="es" href="/es/vibe/">Español</a>');
assert.equal(localizedPage(switcher, "/signup/", "es", "?plan=a&b=$&"),
  '<a lang="en" href="/signup/?plan=a&amp;b=$&amp;">English</a>');
for (const [path, href] of [["//example.org/", "/es/example.org/"], ["/es///example.org/", "/example.org/"]]) {
  const hostile = await localizedAsset(request("", "", "", path),
    { fetch: () => new Response(switcher, { status: 404, headers: { "Content-Type": "text/html" } }) });
  assert.ok((await hostile.text()).includes('href="' + href + '"'));
}

// Run the same blocking script as the browser without requiring a build or Playwright.
const languageScript = new vm.Script(read("public/lang.js"));
function detect({ path = "/videos/?a=1&b=2#medium", languages = ["fr", "es-MX", "en"], userAgent = "Browser",
  cookie = "", saved, lang = "en", detected, blocked = false } = {}) {
  let destination;
  const location = new URL(path, "https://blasto.dev");
  location.replace = value => { destination = value; };
  const document = { documentElement: { lang }, addEventListener() {}, cookie };
  const storage = value => ({ getItem() { if (blocked) throw Error(); return value; }, setItem(key, value) {
    if (blocked) throw Error();
    assert.equal(key, "blasto.lang_detected");
    assert.equal(value, "es");
  } });
  languageScript.runInNewContext({ document, location, URLSearchParams, navigator: { languages, language: "es", userAgent },
    localStorage: storage(saved), sessionStorage: storage(detected) });
  return destination;
}
for (const options of [{}, { languages: [] }, { languages: ["ES-419"] }, { blocked: true },
  { saved: "es", languages: ["en"] }, { cookie: "a=1; blasto_lang_preference=es", languages: ["en"] }]) {
  assert.equal(detect(options), "/es/videos/?a=1&b=2#medium");
}
for (const options of [{ languages: ["en-GB", "es"] }, { languages: ["fr"] }, { saved: "en" },
  { cookie: "blasto_lang_preference=en" }, { detected: "es" }, { lang: "es" }, { userAgent: "Googlebot" },
  ...["/es/", "/es", "/api/greeting", "/blasto.mp4", "/?lang=en", "/?lang=es-MX"].map(path => ({ path }))]) {
  assert.equal(detect(options), undefined, JSON.stringify(options));
}

const canonical = '<link rel="canonical" href="https://blasto.dev/vibe/">';
for (const [lang, own] of [["en", "/vibe/"], ["es", "/es/vibe/"]]) {
  const head = localizedPage(canonical + '<meta property="og:url" content="https://blasto.dev/vibe/">', "/vibe/", lang);
  for (const text of ['<link rel="canonical" href="https://blasto.dev' + own + '">',
    '<link rel="alternate" hreflang="en" href="https://blasto.dev/vibe/">',
    '<link rel="alternate" hreflang="es" href="https://blasto.dev/es/vibe/">',
    '<link rel="alternate" hreflang="x-default" href="https://blasto.dev/vibe/">',
    '<meta property="og:url" content="https://blasto.dev' + own + '">']) assert.ok(head.includes(text), text);
}

// Spanish visitors get the Spanish cuts of the older product films. The current
// Blasto Inc videos stay in English, including on /es/ and /es/videos/.
const player = (name, query = "") => '<video poster="/videos/' + name + '.jpg"><source src="https://videos.blasto.dev/' + name +
  '.mp4' + query + '"><track srclang="en" label="English" src="/videos/' + name + '.vtt" default></video>';
const visit = async (path, body) => (await localizedAsset(new Request("https://blasto.dev/es" + path),
  { fetch: () => new Response(body, { headers: { "Content-Type": "text/html" } }) })).text();
for (const [path, name] of [["/vibe/", "vibe"], ["/bots/", "bots"], ["/pulse/", "pulse"], ["/node/", "node"]]) {
  const english = player("blasto-" + name + "-20261222");
  const spanish = player("blasto-" + name + "-es-20261222").replace('srclang="en" label="English"', 'srclang="es" label="Español"');
  assert.equal(await visit(path, english), spanish);
  assert.equal(await visit(path, spanish), spanish);
  assert.equal(await visit("/videos/", english), english);
}
const current = player("blasto-inc-short-v4-20261225");
assert.equal(await visit("/", current), current);
assert.equal(await visit("/videos/", current), current);
const product = '<video controls playsinline preload="metadata" crossorigin="anonymous" poster="https://videos.blasto.dev/blasto-product-vibe-v4-20261225.jpg"><source src="https://videos.blasto.dev/blasto-product-vibe-v4-20261225.mp4" type="video/mp4"><track kind="captions" src="https://videos.blasto.dev/blasto-product-vibe-v4-20261225.vtt" srclang="en" label="English" default></video>';
assert.equal(await visit("/vibe/", product), product);
assert.equal(await visit("/videos/", product), product);
const hosted = '<button data-src="https://videos.blasto.dev/blasto-inc-long-v4-20261225.mp4" data-poster="https://videos.blasto.dev/blasto-inc-long-v4-20261225.jpg" data-captions="https://videos.blasto.dev/blasto-inc-long-v4-20261225.vtt"></button>';
assert.equal(await visit("/", hosted), hosted);
assert.equal(await visit("/videos/", hosted), hosted);
for (const other of ['<video poster="/blasto-film.jpg"><source src="/blasto.mp4"></video>',
  '<track srclang="en" label="English" src="/other.vtt">', "<p>/videos/blasto-vibe-20261222.mp4</p>"]) {
  assert.equal(await visit("/", other), other);
}
// Screenshots follow the page language. Other images and plain text stay put.
const shot = lang => '<img src="/screenshots/01-vibe-web-idea-generator-' + lang + '.webp" alt="">';
assert.equal(await visit("/", shot("en")), shot("es"));
assert.equal(await visit("/", shot("es")), shot("es"));
for (const other of ['<img src="/other-en.webp">', "<p>/screenshots/01-en.webp</p>"]) assert.equal(await visit("/", other), other);
const binary = new Response("video", { headers: { "Content-Type": "video/mp4" } });
assert.equal(await localizedAsset(request("", "", "", "/es/blog/"), { fetch: () => binary }), binary);
const original = await localizedAsset(request("", "", "en"), assets);
assert.equal(original.headers.get("set-cookie"), null);
assert.equal(await original.text(), html);
console.log("Checked " + Object.keys(en).length + " bilingual messages, language paths and localized dates and times.");

const navigation = read("navigation.blasto");
for (const [key, fallback] of Object.entries(en)) {
  if (!key.startsWith("waitlist.") || key === "waitlist.method") continue;
  assert.ok(navigation.includes(">" + fallback + "<"), key);
  assert.ok(spanishPage(navigation).includes(">" + es[key] + "<"), key);
}
