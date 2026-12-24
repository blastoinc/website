import { decide, invoke } from "../blasto/blasto-runtime.mjs";
import en from "./locales/en.json" with { type: "json" };
import es from "./locales/es.json" with { type: "json" };
import { formatPublicationTimes } from "./datetime.mjs";
import { injectTurnstileSiteKey } from "../turnstile.mjs";

const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// Match whole, escaped Blasto text nodes. Keep the compiler's original English
// output usable offline and leave authored articles, links and code intact.
const workPrefix = en["updates.work"].split("{{number}}")[0];
const translations = new Map(Object.entries(en).map(([key, text]) => [escape(text), escape(es[key])]));

function translate(text) {
  const value = text.trim().replace(/ ↗$/, "");
  const number = value.startsWith(workPrefix) ? value.slice(workPrefix.length) : "";
  const translated = /^\d+$/.test(number)
    ? escape(es["updates.work"].replace("{{number}}", number))
    : translations.get(value);
  return translated ? text.replace(value, () => translated) : text;
}

// Screenshots carry their language in the file name.
const englishShot = /( src="\/screenshots\/[\w-]+-)en(\.webp")/;

export function spanishPage(html) {
  return formatPublicationTimes(html, "es").replace(/<(script|style|code|pre)\b[^>]*>[\s\S]*?<\/\1>|<[^>]+>|[^<]+/gi,
    (part, verbatim) => {
      if (verbatim) return part;
      if (!part.startsWith("<")) return translate(part);
      if (part.startsWith("<html ")) return part.replace('lang="en"', 'lang="es"');
      return part.replace(/ (aria-label|alt|content|title)="([^"]*)"/g,
        (_, name, value) => ' ' + name + '="' + translate(value) + '"')
        .replace(englishShot, "$1es$2");
    });
}

// Point the promo and product players at the Spanish cuts. Only these asset
// URLs change, plus the language of a caption track whose file was swapped.
const englishCut = /(="(?:https:\/\/videos\.blasto\.dev|\/videos)\/blasto-(?:inc-short|vibe|bots|pulse|node))(-20261222\.(?:mp4|jpg|vtt)")/g;

export function spanishVideos(html) {
  return html.replace(/<(?:video|source|track|a)\b[^>]*>/g, tag => {
    const swapped = tag.replace(englishCut, "$1-es$2");
    return swapped === tag ? tag : swapped.replace('srclang="en" label="English"', 'srclang="es" label="Español"');
  });
}

const origin = "https://blasto.dev";

// Keep Spanish visitors on /es/. Files with an extension, API routes and other
// hosts have no Spanish path.
function spanishLinks(html) {
  return html.replace(/<a\b[^>]*>/g, tag => tag.replace(/( href=")((?:https:\/\/blasto\.dev)?)(\/(?!\/)[^"]*|)"/,
    (link, start, host, path) => (!host && !path) || /^\/(?:api|es)(?:[/?#]|$)|^[^?#]*\.\w+(?:[?#]|$)/.test(path)
      ? link : start + host + "/es" + (path || "/") + '"'));
}

// Render the built English HTML for one language. The path has no /es prefix.
// Live verification uses the same function to predict the deployed bytes.
export function localizedPage(html, path, lang, search = "") {
  if (lang === "es") {
    html = spanishPage(html);
    // The video library intentionally lists both languages.
    if (!/^\/videos(?:\/|$)/.test(path)) html = spanishVideos(html);
    html = spanishLinks(html);
  }
  // Write the alternate destination after spanishLinks so English stays unprefixed.
  const alternate = lang === "es" ? "en" : "es";
  const href = (alternate === "es" ? "/es" : "") + path + search;
  const label = alternate === "es" ? en["nav.spanish"] : es["nav.english"];
  return html
    .replace(/<a lang="es" href="\?lang=es">[^<]*<\/a>/, () =>
      '<a lang="' + alternate + '" href="' + escape(href) + '">' + escape(label) + '</a>')
    .replace(/<link rel="canonical" href="https:\/\/blasto\.dev(\/[^"]*)">/, (_, page) => {
      const link = (attributes, prefix) => "<link " + attributes + ' href="' + origin + prefix + page + '">';
      return [link('rel="canonical"', lang === "es" ? "/es" : ""), link('rel="alternate" hreflang="en"', ""),
        link('rel="alternate" hreflang="es"', "/es"), link('rel="alternate" hreflang="x-default"', "")].join("\n  ");
    })
    .replace(/(<meta property="og:url" content="https:\/\/blasto\.dev)(\/[^"]*">)/, (_, start, page) =>
      start + (lang === "es" ? "/es" : "") + page);
}

// The path alone selects the language. Every /es/ page renders the English
// asset at the same path without the prefix.
export async function localizedAsset(request, assets, env = {}) {
  const url = new URL(request.url);
  const { lang, path, redirect } = decide("page", {
    path: url.pathname, selected: url.searchParams.get("lang")?.trim().toLowerCase().split("-")[0] || "",
  });
  if (redirect) {
    url.searchParams.delete("lang");
    url.pathname = redirect;
    return Response.redirect(url.href, 302);
  }

  if (lang === "es") {
    url.pathname = path;
    request = new Request(url, request);
  }
  const response = await assets.fetch(request);
  const headers = new Headers(response.headers);
  // Asset redirects, such as adding a trailing slash, must stay in Spanish.
  if (lang === "es" && headers.has("Location")) {
    const target = new URL(headers.get("Location"), url);
    const location = invoke("location", JSON.stringify({
      lang, same: target.origin === url.origin, target: target.pathname + target.search + target.hash,
    }));
    if (location) {
      headers.set("Location", location);
      return new Response(response.body, { status: response.status, headers });
    }
  }
  if (!/^text\/html\b/i.test(response.headers.get("Content-Type")) ||
      ![200, 404].includes(response.status)) return response;

  headers.set("Content-Language", lang);
  const policy = JSON.parse(invoke("html"));
  headers.set("Cache-Control", policy.cache);
  for (const key of policy.remove) headers.delete(key);
  url.searchParams.delete("lang");
  const body = response.body && injectTurnstileSiteKey(localizedPage(await response.text(), path, lang, url.search), env.TURNSTILE_SITE_KEY);
  return new Response(body, { status: response.status, headers });
}
