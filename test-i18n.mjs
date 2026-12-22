import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DEFAULT_LANGUAGE, INTL_LOCALES, SUPPORTED_LANGUAGES, languageFromAcceptLanguage,
  normalizeLanguage, requestLanguage } from "./i18n/languages.mjs";
import { formatPublicationTimes, formatDate, formatTime, formatDateTime, formatRelativeTime } from "./i18n/datetime.mjs";
import { localizedAsset, spanishPage } from "./i18n/site.mjs";
import { prepareUpdates } from "./updates.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const spec = JSON.parse(read("spec/i18n.json"));
assert.equal(spec.version, 5);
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
  for (const catalog of [en, es]) assert.ok(catalog[key].trim(), key);
  assert.deepEqual(placeholders(en[key]), placeholders(es[key]), key);
}
assert.equal(new Set(Object.values(en)).size, Object.keys(en).length, "Ambiguous Blasto fallback text");

const root = new URL(".", import.meta.url);
const files = readdirSync(root).filter(file => !file.startsWith("test-"));
for (const dir of ["public", "i18n"]) {
  for (const file of readdirSync(new URL(dir, root), { recursive: true })) files.push(dir + "/" + file);
}
for (const file of files.filter(path => /\.(blasto|m?js|html)$/.test(path))) {
  const source = read(file);
  for (const [, key] of source.matchAll(/(?:\bt\(\s*|\b(?:en|es)\[)["'`](.*?)["'`]/g)) {
    assert.ok(Object.hasOwn(en, key) && Object.hasOwn(es, key), file + " references " + key);
  }
  assert.doesNotMatch(source, /(?:toLocale(?:Date|Time)?String|Intl\.DateTimeFormat)\s*\(\s*["'`]en(?:-[a-z]+)?["'`]/i, file);
  assert.doesNotMatch(source, /\b\d{1,2}:\d{2}\s*[ap]m\b/i, file);
  assert.doesNotMatch(source, /["'`](?:Sun|Mon)(?:day)?["'`]\s*,\s*["'`](?:Mon|Tue)(?:day|sday)?["'`]/i, file);
  assert.doesNotMatch(source, /["'`]Jan(?:uary)?["'`]\s*,\s*["'`]Feb(?:ruary)?["'`]/i, file);
}

// Every translatable text node and card argument on the product pages must
// resolve, even when a contributor changes the English fallback in Blasto.
const known = new Set(Object.values(en));
for (const file of ["home", "pulse", "vibe", "bots", "core", "node", "pricing"]) {
  const source = read(file + ".blasto");
  const check = text => {
    text = text.trim().replaceAll("&amp;", "&");
    if (!/[a-z]/i.test(text) || /^(?:Blasto(?: Inc| Pulse| Bots| Core| Vibe| Complete)?|(?:Pulse|Vibe|Bots|Core)(?: \+ (?:Vibe|Bots|Core))*)$/.test(text)) return;
    assert.ok(known.has(text), file + " missing translation for " + text);
  };
  for (const [, text] of source.matchAll(/>([^<`]+)</g)) check(text);
  for (const match of source.matchAll(/card\("[^"]+", "([^"]+)", "([^"]+)", "([^"]+)"\)/g)) match.slice(1).forEach(check);
}
for (const item of JSON.parse(read("updates.json"))) {
  for (const field of ["title", "summary"]) assert.equal(en["updates." + item.pr + "." + field], item[field]);
}
for (const tag of ["es-MX", "ES", "es-419"]) assert.equal(normalizeLanguage(tag), "es");
assert.equal(normalizeLanguage("en-GB"), "en");
assert.equal(normalizeLanguage("de"), null);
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

const request = (query, cookie, accept) => new Request("https://blasto.dev/blog/" + query,
  { headers: { cookie, "accept-language": accept } });
assert.equal(requestLanguage(request("", "", "fr")).lang, "en");
assert.equal(requestLanguage(request("", "x=y; lang=en", "es")).lang, "en");
assert.equal(requestLanguage(request("?lang=en", "lang=es", "es")).lang, "en");
assert.equal(requestLanguage(request("?lang=xx", "", "es")).lang, "es");
const html = formatPublicationTimes(`<html lang="en" dir="ltr"><nav aria-label="Main">Home</nav>
<h1>Find the problem.<br><em>Ship the fix.</em></h1><code>Home</code>
<time datetime="${day}"></time><time datetime="19:30"></time><a>See the work on GitHub #42</a></html>`);
assert.ok(html.includes(formatDate(day, "en")));
const assets = { fetch: () => new Response(html, { headers: { "Content-Type": "text/html", ETag: "original" } }) };
const result = await localizedAsset(request("?lang=es", "lang=en", "en"), assets);
assert.match(result.headers.get("set-cookie"), /^lang=es;/);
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
for (const catalog of [en, es]) {
  assert.ok(!Object.keys(catalog).some(key => key === "nav.docs" || key.startsWith("docs.")));
  assert.ok(read("public/signup/signup.js").includes(JSON.stringify(catalog["signup.help"])));
}
const negotiated = await localizedAsset(request("", "", "es-419"), assets);
assert.equal(await negotiated.text(), page);
assert.equal(negotiated.headers.get("set-cookie"), null);
const binary = new Response("video", { headers: { "Content-Type": "video/mp4" } });
assert.equal(await localizedAsset(request("?lang=es", "", ""), { fetch: () => binary }), binary);
const original = await localizedAsset(request("", "", "en"), assets);
assert.equal(original.headers.get("set-cookie"), null);
assert.equal(await original.text(), html);
console.log("Checked " + Object.keys(en).length + " bilingual messages, negotiation and localized dates and times.");
