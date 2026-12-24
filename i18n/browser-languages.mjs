// build-site.mjs publishes this file to browsers as /i18n/languages.mjs, next to the
// Intl helpers in datetime.mjs. Browsers cannot load the Worker's Wasm. The Worker
// uses languages.mjs, and test-i18n.mjs checks that both read tags the same way.
export const SUPPORTED_LANGUAGES = ["en", "es"];
export const DEFAULT_LANGUAGE = "en";
export const INTL_LOCALES = { en: "en-US", es: "es-ES" };
export const atTimeWord = { en: "at", es: "a las" };

export function normalizeLanguage(tag) {
  const primary = typeof tag === "string" && tag.trim().toLowerCase().split("-")[0];
  return SUPPORTED_LANGUAGES.includes(primary) ? primary : null;
}

export const localeFor = lang => INTL_LOCALES[normalizeLanguage(lang) ?? DEFAULT_LANGUAGE];
