// The Worker renders by path. Only an explicit choice persists across visits.
(() => {
  const preference = "blasto.lang_preference";
  const detected = "blasto.lang_detected";
  function savedLanguage() {
    try {
      const lang = localStorage.getItem(preference);
      if (lang === "en" || lang === "es") return lang;
    } catch { /* Try the cookie when local storage is unavailable. */ }
    try { return document.cookie.match(/(?:^|;\s*)blasto_lang_preference=(en|es)(?:;|$)/)?.[1]; } catch {}
  }

  document.addEventListener("click", event => {
    const link = event.target.closest("footer a[lang]");
    if (!link || !["en", "es"].includes(link.lang) || event.defaultPrevented) return;
    try { localStorage.setItem(preference, link.lang); } catch {}
    try {
      document.cookie = "blasto_lang_preference=" + link.lang + "; Path=/; Max-Age=31536000; SameSite=Lax";
    } catch { /* Cookies may be blocked independently. */ }
    // The player can update the fragment without loading another page.
    link.hash = location.hash;
    if (link.lang === "en" && savedLanguage() !== "en") {
      // With all storage blocked, keep the explicit choice on this navigation.
      const url = new URL(link.href);
      url.searchParams.set("lang", "en");
      link.href = url.href;
    }
  });

  const { pathname, search, hash } = location;
  if (document.documentElement.lang !== "en" || /^\/(?:es|api)(?:\/|$)/i.test(pathname) ||
      /\.[^/]+$/.test(pathname) || /bot|crawl|spider|slurp|preview/i.test(navigator.userAgent) ||
      /^(en|es)(-|$)/i.test(new URLSearchParams(search).get("lang")?.trim())) return;

  const saved = savedLanguage();
  if (saved === "en") return;
  if (!saved) {
    try { if (sessionStorage.getItem(detected)) return; } catch {}
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
    const first = languages.find(tag => /^(en|es)(-|$)/i.test(tag));
    if (!/^es/i.test(first)) return;
    try { sessionStorage.setItem(detected, "es"); } catch { /* /es/ still prevents a loop. */ }
  }
  location.replace("/es" + pathname + search + hash);
})();
