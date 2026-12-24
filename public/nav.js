// The same five links move between the top bar and the mobile sheet.
{
  const header = document.querySelector("header.wrap");
  const sheet = document.getElementById("site-menu");
  const trigger = header.querySelector(".menu-trigger");
  const close = sheet.querySelector("[data-blasto-nav-close]");
  const mobile = matchMedia("(max-width: 1079px)");
  const menu = sheet.querySelector(".nav-products");
  const button = menu.querySelector("button");
  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  const setOpen = open => button.setAttribute("aria-expanded", String(open));

  BlastoUI.initTheme();
  document.querySelector("footer [data-blasto-theme-control]").hidden = false;

  // Another Blasto subdomain can update the shared cookie while this tab is away.
  function syncPreference() {
    const preference = BlastoUI.getPreference();
    if (preference !== document.documentElement.dataset.theme) BlastoUI.applyTheme(preference);
    try {
      if (document.cookie.includes("blasto_theme_preference=") &&
          localStorage.getItem("blasto.theme_preference") !== preference) {
        localStorage.setItem("blasto.theme_preference", preference);
      }
    } catch { /* Storage is optional. */ }
  }
  syncPreference();
  addEventListener("pageshow", event => { if (event.persisted) syncPreference(); });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) syncPreference();
  });

  // Blasto UI moves an open sheet outside the blurred header. Restore the
  // original element and its keyboard order when returning to a wide screen.
  function layout() {
    BlastoUI.closeNavSheet();
    setOpen(false);
    sheet.classList.toggle("blasto-nav-sheet", mobile.matches);
    sheet.hidden = mobile.matches;
    trigger.hidden = close.hidden = !mobile.matches;
    if (!mobile.matches) {
      for (const attr of ["role", "aria-modal", "tabindex"]) sheet.removeAttribute(attr);
      header.append(sheet);
    }
  }
  BlastoUI.initNavSheet(sheet);
  mobile.addEventListener("change", layout);
  layout();

  menu.dataset.ready = "";
  button.addEventListener("click", () => setOpen(!isOpen()));
  button.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    setOpen(true);
    menu.querySelector("a").focus();
  });
  sheet.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !isOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    button.focus();
  });
  menu.addEventListener("focusout", event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener("pointerdown", event => {
    if (!menu.contains(event.target)) setOpen(false);
  });
  addEventListener("pagehide", () => {
    setOpen(false);
    BlastoUI.closeNavSheet();
  });
}
