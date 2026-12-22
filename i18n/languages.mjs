export const SUPPORTED_LANGUAGES = ["en", "es"];
export const DEFAULT_LANGUAGE = "en";
export const INTL_LOCALES = { en: "en-US", es: "es-ES" };
export const atTimeWord = { en: "at", es: "a las" };

export function normalizeLanguage(tag) {
  const primary = typeof tag === "string" && tag.trim().toLowerCase().split("-")[0];
  return SUPPORTED_LANGUAGES.includes(primary) ? primary : null;
}

export const localeFor = lang => INTL_LOCALES[normalizeLanguage(lang) ?? DEFAULT_LANGUAGE];

export function languageFromAcceptLanguage(header) {
  let best = null, weight = 0;
  for (const entry of (header ?? "").split(",")) {
    const [tag, ...params] = entry.split(";");
    const lang = normalizeLanguage(tag);
    const quality = params.find(param => /^\s*q\s*=/i.test(param));
    const q = quality === undefined ? 1 : Number(quality.split("=")[1]);
    if (lang && q > weight && q <= 1) {
      best = lang;
      weight = q;
    }
  }
  return best;
}

export function requestLanguage(request) {
  const selected = normalizeLanguage(new URL(request.url).searchParams.get("lang"));
  const cookie = request.headers.get("cookie")?.match(/(?:^|;\s*)lang=([^;]+)/)?.[1];
  const lang = selected ?? normalizeLanguage(cookie)
    ?? languageFromAcceptLanguage(request.headers.get("accept-language")) ?? DEFAULT_LANGUAGE;
  return { lang, selected };
}
