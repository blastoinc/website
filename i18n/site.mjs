import { decide, invoke, shards } from "../blasto/blasto-runtime.mjs";
import en from "./locales/en.json" with { type: "json" };
import es from "./locales/es.json" with { type: "json" };
import { formatPublicationTimes } from "./datetime.mjs";

// blasto/pages.blasto translates text and rewrites links, players and metadata.
// Spanish pages run those passes separately so a long guide stays inside Blasto's
// iteration budget. Build the escaped word list from the catalogs once per isolate.
let words;
function lexicon() {
  return words ??= invoke("lexicon", JSON.stringify({ english: shards(Object.entries(en)),
    spanish: shards(Object.keys(en).map(key => [key, es[key]])) }));
}
const noWords = JSON.stringify({ first: {}, second: {}, more: [], work: "", work_spanish: "" });
// Splice the prepared list instead of parsing and writing it again for every page.
const withLexicon = (fields, list) => JSON.stringify(fields).slice(0, -1) + ',"lexicon":' + list + "}";

export function spanishPage(html) {
  return invoke("spanishText", withLexicon({ html: formatPublicationTimes(html, "es") }, lexicon()));
}

export function spanishVideos(html) {
  return invoke("spanishVideos", JSON.stringify({ html }));
}

export function spanishTargets(html, path, links) {
  return invoke("spanishTargets", JSON.stringify({ html, path, links }));
}

// Render the built English HTML for one language. The path has no /es prefix.
// Live verification uses the same function to predict the deployed bytes.
export function localizedPage(html, path, lang, search = "", siteKey = "") {
  const spanish = lang === "es";
  let body = html;
  if (spanish) {
    body = spanishPage(html);
    body = spanishTargets(body, path, true);
  }
  const page = { html: body, path, lang, search,
    site_key: siteKey, english_label: es["nav.english"], spanish_label: en["nav.spanish"] };
  return invoke("localize", '{"page":' + withLexicon(page, noWords) + "}");
}

// The path alone selects the language. Every /es/ page renders the English
// asset at the same path without the prefix.
export async function localizedAsset(request, assets, env = {}) {
  const url = new URL(request.url);
  const { lang, path, redirect, status } = decide("page", { path: url.pathname, selected: url.searchParams.get("lang") ?? "" });
  if (redirect) {
    url.searchParams.delete("lang");
    url.pathname = redirect;
    return Response.redirect(url.href, status);
  }

  if (lang === "es") {
    url.pathname = path;
    request = new Request(url, request);
  }
  const response = await assets.fetch(request);
  const headers = new Headers(response.headers);
  // Asset redirects, such as adding a trailing slash, must stay in Spanish.
  if (headers.has("Location")) {
    const target = new URL(headers.get("Location"), url);
    const location = invoke("location", JSON.stringify({
      lang, same: target.origin === url.origin, target: target.pathname + target.search + target.hash,
    }));
    if (location) {
      headers.set("Location", location);
      return new Response(response.body, { status: response.status, headers });
    }
  }
  const policy = decide("rendered", { media: response.headers.get("Content-Type") ?? "", status: response.status, lang });
  if (!policy.render) return response;

  for (const [key, value] of Object.entries(policy.set)) headers.set(key, value);
  for (const key of policy.remove) headers.delete(key);
  url.searchParams.delete("lang");
  const siteKey = typeof env.TURNSTILE_SITE_KEY === "string" ? env.TURNSTILE_SITE_KEY : "";
  const body = response.body && localizedPage(await response.text(), path, lang, url.search, siteKey);
  return new Response(body, { status: response.status, headers });
}
