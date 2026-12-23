import en from "./locales/en.json" with { type: "json" };
import es from "./locales/es.json" with { type: "json" };
import { formatPublicationTimes } from "./datetime.mjs";
import { requestLanguage } from "./languages.mjs";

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

export function spanishPage(html) {
  return formatPublicationTimes(html, "es").replace(/<(script|style|code|pre)\b[^>]*>[\s\S]*?<\/\1>|<[^>]+>|[^<]+/gi,
    (part, verbatim) => {
      if (verbatim) return part;
      if (!part.startsWith("<")) return translate(part);
      if (part.startsWith("<html ")) return part.replace('lang="en"', 'lang="es"');
      return part.replace(/ (aria-label|alt|content|title)="([^"]*)"/g,
        (_, name, value) => ' ' + name + '="' + translate(value) + '"');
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

export async function localizedAsset(request, assets) {
  const response = await assets.fetch(request);
  if (!/^text\/html\b/i.test(response.headers.get("Content-Type")) ||
      ![200, 404].includes(response.status)) return response;

  const { lang, selected } = requestLanguage(request);
  const headers = new Headers(response.headers);
  headers.append("Vary", "Accept-Language, Cookie");
  headers.set("Content-Language", lang);
  headers.set("Cache-Control", "private, no-store");
  if (selected) headers.append("Set-Cookie", `lang=${selected}; Path=/; Max-Age=31536000; SameSite=Lax; Secure; HttpOnly`);
  let body = response.body;
  if (lang === "es") {
    for (const key of ["Content-Length", "Content-Encoding", "ETag", "Last-Modified"]) headers.delete(key);
    if (body) {
      body = spanishPage(await response.text());
      // The video library intentionally lists both languages.
      if (!/^\/videos(?:\/|$)/.test(new URL(request.url).pathname)) body = spanishVideos(body);
    }
  }
  return new Response(body, { status: response.status, headers });
}
