import { decide, invoke } from "../blasto/blasto-runtime.mjs";
import { DEFAULT_LANGUAGE, INTL_LOCALES } from "./browser-languages.mjs";
export { atTimeWord, DEFAULT_LANGUAGE, INTL_LOCALES, SUPPORTED_LANGUAGES } from "./browser-languages.mjs";

// blasto/language.blasto holds the rules. An empty answer means unsupported.
export function normalizeLanguage(tag) {
  return typeof tag === "string" && invoke("language", JSON.stringify({ tag })) || null;
}

export const localeFor = lang => INTL_LOCALES[normalizeLanguage(lang) ?? DEFAULT_LANGUAGE];

export function languageFromAcceptLanguage(header) {
  return invoke("acceptLanguage", JSON.stringify({ header: header ?? "" })) || null;
}

export function requestLanguage(request) {
  const { lang, selected } = decide("negotiate", { query: new URL(request.url).searchParams.get("lang") ?? "",
    cookie: request.headers.get("cookie") ?? "", accept: request.headers.get("accept-language") ?? "" });
  return { lang, selected: selected || null };
}
