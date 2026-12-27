/*! Blasto UI 2.2.0: shared browser helpers. Vendored from blastoinc/branding/ui; do not edit copies.
    Classic script, no dependencies. Exposes window.BlastoUI. Pair with blasto-ui.css.
    Node can load it too (module.exports, or globalThis.BlastoUI from an ES module) for tests and server rendering. */
(function (window, document) {
  "use strict";
  var commonJs = typeof module === "object" && module && module.exports ? module : null;
  if (window.BlastoUI) {
    if (commonJs) commonJs.exports = window.BlastoUI;
    return;
  }

  /* ---------- Strings (formal usted in Spanish). Override with BlastoUI.setStrings({...}). ---------- */
  var STRINGS = {
    en: {
      working: "Working…", done: "Done", stillWorking: "Still working…", failed: "Something went wrong. Try again.",
      retry: "Retry", dismiss: "Dismiss", details: "Details", status: "Status", requestId: "Request ID",
      more: "+{n} more", close: "Close",
      dirty: "Unsaved changes", saving: "Saving…", savedNow: "Saved just now", savedAt: "Saved {time}", saveFailed: "Not saved",
      theme: "Theme", system: "System", light: "Light", dark: "Dark",
      switchApp: "Switch Blasto app", yourApps: "Your Blasto apps", currentApp: "Current app"
    },
    es: {
      working: "Procesando…", done: "Listo", stillWorking: "Todavía en curso…", failed: "Algo salió mal. Inténtelo de nuevo.",
      retry: "Reintentar", dismiss: "Descartar", details: "Detalles", status: "Estado", requestId: "ID de solicitud",
      more: "+{n} más", close: "Cerrar",
      dirty: "Cambios sin guardar", saving: "Guardando…", savedNow: "Guardado ahora mismo", savedAt: "Guardado a las {time}", saveFailed: "No se guardó",
      theme: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro",
      switchApp: "Cambiar de aplicación de Blasto", yourApps: "Sus aplicaciones de Blasto", currentApp: "Aplicación actual"
    }
  };
  var overrides = {};

  function lang() { return (document && document.documentElement.lang) || "en"; }
  function locale(language) { return /^es\b/i.test(language || lang()) ? "es" : "en"; }
  function t(key, value, language) {
    var text = overrides[key] || STRINGS[locale(language)][key];
    return value === undefined ? text : text.replace(/\{\w+\}/, function () { return value; });
  }
  function setStrings(map) { Object.assign(overrides, map); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (tag === "button") node.type = "button";
    return node;
  }
  function setText(node, text) { if (node.textContent !== text) node.textContent = text; }
  function formatTime(value) {
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date)) return String(value);
    try {
      return date.toLocaleTimeString(lang(), { hour: "numeric", minute: "2-digit" });
    } catch (e) {
      return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
  }

  var liveRegion;
  function announce(message) {
    if (!liveRegion || !liveRegion.isConnected) {
      liveRegion = el("div", "blasto-sr-only");
      liveRegion.setAttribute("aria-live", "polite");
      document.body.appendChild(liveRegion);
    }
    liveRegion.textContent = "";
    setTimeout(function () { liveRegion.textContent = message; }, 50); // lets a repeated message be read again
  }

  /* ---------- runAction: idle -> busy -> success | error -> idle ---------- */
  var SPINNER_DELAY_MS = 150;
  var actions = new WeakMap(); // button -> { busy, restore }
  var errorBoxes = new WeakMap(); // button -> auto-created or adjacent .action-error

  function prepareButton(button) {
    var label = button.querySelector(".btn-label");
    if (!label) {
      label = el("span", "btn-label");
      while (button.firstChild) label.appendChild(button.firstChild);
      button.appendChild(label);
    }
    var spinner = button.querySelector(".btn-spinner");
    if (!spinner) {
      spinner = el("span", "btn-spinner");
      spinner.setAttribute("aria-hidden", "true");
      spinner.hidden = true;
      button.insertBefore(spinner, button.firstChild);
    }
    return { label: label, spinner: spinner };
  }

  function errorBoxFor(button, opts) {
    if (opts.errorBox) return opts.errorBox;
    var box = errorBoxes.get(button);
    if (box && box.isConnected) return box;
    box = button.nextElementSibling;
    if (!box || !box.classList.contains("action-error")) {
      box = el("div", "action-error");
      box.setAttribute("role", "alert");
      box.hidden = true;
      var group = button.closest(".action-group, .form-actions");
      if (group) group.appendChild(box); // below the buttons, not between them
      else button.insertAdjacentElement("afterend", box);
    }
    errorBoxes.set(button, box);
    return box;
  }

  function clearError(box) {
    if (!box) return;
    box.hidden = true;
    box.textContent = "";
  }

  function errorMessage(error) {
    var message = typeof error === "string" ? error : error && error.message;
    return message ? String(message).replace(/^(Uncaught )?Error:\s*/, "") : t("failed");
  }

  function showError(box, error, retry, focusTarget) {
    box.textContent = "";
    box.classList.add("action-error");
    if (!box.hasAttribute("role")) box.setAttribute("role", "alert");
    box.appendChild(el("span", "action-error-message", errorMessage(error)));

    var retryButton = el("button", "link-btn", t("retry"));
    retryButton.addEventListener("click", retry);
    var dismissButton = el("button", "link-btn", t("dismiss"));
    dismissButton.addEventListener("click", function () { clearError(box); focusTarget.focus(); });
    var buttons = el("span", "action-error-actions");
    buttons.append(retryButton, dismissButton);
    box.appendChild(buttons);

    var facts = [];
    if (error && error.status) facts.push(t("status") + ": " + error.status);
    if (error && error.requestId) facts.push(t("requestId") + ": " + error.requestId);
    if (facts.length) {
      var details = el("details");
      details.append(el("summary", "", t("details")), el("div", "", facts.join(" · ")));
      box.appendChild(details);
    }
    box.hidden = false;
  }

  /**
   * Runs task() under the four-state button contract. A failed task resolves with ok: false instead of rejecting.
   * opts: pendingLabel, successLabel, errorBox, statusStrip, successStatus (strip state or fn(result)),
   *       toast (true or a message, on success), stillWorkingMs (10000; 0 = off), resetMs (1500), onSuccess(result), onError(error)
   * Resolves to { ok: true, value } | { ok: false, error } | { ok: false, busy: true } when already running.
   */
  function runAction(button, task, opts) {
    opts = opts || {};
    var previous = actions.get(button);
    if (previous && previous.busy) return Promise.resolve({ ok: false, busy: true });
    if (previous) previous.restore();

    var parts = prepareButton(button);
    var idleNodes = Array.from(parts.label.childNodes);
    var hadFocus = document.activeElement === button;
    var box = errorBoxFor(button, opts);
    var strip = opts.statusStrip;
    var stripBefore = null;
    var resetTimer;
    var entry = { busy: true, restore: restore };
    actions.set(button, entry);

    function restore() {
      clearTimeout(resetTimer);
      parts.label.replaceChildren.apply(parts.label, idleNodes);
      parts.spinner.hidden = true;
      button.style.minWidth = "";
      button.removeAttribute("data-state");
      actions.delete(button);
    }
    function settle(state) {
      clearTimeout(spinnerTimer);
      clearTimeout(slowTimer);
      if (stripBefore !== null && statusStrip.get(strip).summary === t("stillWorking")) statusStrip.update(strip, { summary: stripBefore });
      entry.busy = false;
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.dataset.state = state;
      if (hadFocus && (!document.activeElement || document.activeElement === document.body)) button.focus({ preventScroll: true });
      resetTimer = setTimeout(restore, opts.resetMs === undefined ? 1500 : opts.resetMs);
    }

    clearError(box);
    button.style.minWidth = button.offsetWidth + "px"; // no layout jump when the label shortens
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.dataset.state = "busy";
    var spinnerTimer = setTimeout(function () { // skip the flicker on fast requests
      parts.spinner.hidden = false;
      parts.label.textContent = opts.pendingLabel || t("working");
    }, SPINNER_DELAY_MS);
    var slowMs = opts.stillWorkingMs === undefined ? 10000 : opts.stillWorkingMs;
    var slowTimer = slowMs > 0 ? setTimeout(function () {
      if (strip) {
        stripBefore = statusStrip.get(strip).summary || "";
        statusStrip.update(strip, { summary: t("stillWorking") });
      } else {
        parts.label.textContent = t("stillWorking");
        announce(t("stillWorking"));
      }
    }, slowMs) : 0;

    return new Promise(function (resolve) { resolve(task()); }).then(function (value) {
      var label = opts.successLabel || t("done");
      settle("success");
      parts.spinner.hidden = false;
      parts.label.textContent = label;
      if (strip && opts.successStatus) statusStrip.update(strip, typeof opts.successStatus === "function" ? opts.successStatus(value) : opts.successStatus);
      if (opts.toast) toast(opts.toast === true ? label : opts.toast, { kind: "success" });
      else announce(label);
      if (opts.onSuccess) opts.onSuccess(value); // runs last, so it may disable the button by policy
      return { ok: true, value: value };
    }, function (error) {
      settle("error");
      parts.spinner.hidden = true;
      parts.label.replaceChildren.apply(parts.label, idleNodes);
      showError(box, error, function () { button.focus({ preventScroll: true }); runAction(button, task, opts); }, button);
      if (opts.onError) opts.onError(error);
      return { ok: false, error: error };
    });
  }

  /* ---------- Toasts ---------- */
  var MAX_TOASTS = 3;
  var TOAST_ICONS = { success: "✓", info: "i", warning: "!", error: "!" };

  function toastRegion() {
    var region = document.getElementById("blasto-toasts");
    if (!region) {
      region = el("div", "toast-region");
      region.id = "blasto-toasts";
      region.setAttribute("aria-live", "polite");
      region.setAttribute("aria-relevant", "additions");
      document.body.appendChild(region);
    }
    return region;
  }

  function collapseToasts(region) {
    var toasts = region.querySelectorAll(".toast");
    toasts.forEach(function (node, i) { node.hidden = i >= MAX_TOASTS; });
    var more = region.querySelector(".toast-more");
    var extra = toasts.length - MAX_TOASTS;
    if (extra > 0) {
      if (!more) {
        more = el("div", "toast-more");
        more.setAttribute("aria-live", "off");
        region.appendChild(more);
      }
      setText(more, t("more", extra));
    } else if (more) more.remove();
  }

  /**
   * toast(message, { kind: "success"|"info"|"warning"|"error", action: { label, onClick }, durationMs })
   * Success and info close after 4 s; warnings and errors stay until dismissed. durationMs: 0 keeps any toast open.
   */
  function toast(message, opts) {
    opts = opts || {};
    var kind = opts.kind === "danger" ? "error" : TOAST_ICONS[opts.kind] ? opts.kind : "info";
    var sticky = kind === "error" || kind === "warning";
    var remaining = opts.durationMs === undefined ? (sticky ? 0 : 4000) : opts.durationMs;
    var region = toastRegion();
    var node = el("div", "toast toast-" + kind);
    var timer = 0, startedAt = 0;

    if (kind === "error") node.setAttribute("role", "alert");
    var icon = el("span", "toast-icon", TOAST_ICONS[kind]);
    icon.setAttribute("aria-hidden", "true");
    node.append(icon, el("span", "toast-message", message));
    if (opts.action) {
      var actionButton = el("button", "link-btn", opts.action.label);
      actionButton.addEventListener("click", function () { dismiss(); opts.action.onClick(); });
      node.appendChild(actionButton);
    }
    var close = el("button", "icon-btn toast-close", "✕");
    close.setAttribute("aria-label", t("dismiss"));
    close.addEventListener("click", dismiss);
    node.appendChild(close);

    function dismiss() {
      clearTimeout(timer);
      node.remove();
      collapseToasts(region);
    }
    function pause() {
      if (!timer) return;
      clearTimeout(timer);
      timer = 0;
      remaining -= Date.now() - startedAt;
    }
    function resume() {
      if (timer || remaining <= 0 || node.matches(":hover, :focus-within")) return;
      startedAt = Date.now();
      timer = setTimeout(dismiss, remaining);
    }
    if (remaining > 0) {
      node.addEventListener("mouseenter", pause);
      node.addEventListener("focusin", pause);
      node.addEventListener("mouseleave", function () { remaining = Math.max(remaining, 500); resume(); });
      node.addEventListener("focusout", function () { setTimeout(function () { remaining = Math.max(remaining, 500); resume(); }); });
    }
    region.insertBefore(node, region.firstChild);
    collapseToasts(region);
    resume();
    return { element: node, dismiss: dismiss };
  }

  /* ---------- Form dirty / saving / saved / error ---------- */
  var unsaved = new Set();
  var savedTimers = new WeakMap();

  function warnBeforeUnload(event) {
    if (!hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = "";
  }
  function hasUnsavedChanges() {
    unsaved.forEach(function (form) { if (!form.isConnected) unsaved.delete(form); });
    return unsaved.size > 0;
  }

  /**
   * state: true | "dirty" | "saving" | "saved" | "error" | false | "clean"
   * Uses the form's .form-status element, or creates one after its submit button. Leaving the page warns until saved or clean.
   */
  function setFormDirty(form, state, message) {
    state = state === true || state === undefined ? "dirty" : state === false ? "clean" : state;
    var status = form.querySelector(".form-status");
    if (!status) {
      status = el("span", "form-status");
      status.setAttribute("role", "status");
      var submit = form.querySelector('[type="submit"], button:not([type])');
      if (submit) submit.insertAdjacentElement("afterend", status);
      else form.appendChild(status);
    }
    var text = { dirty: t("dirty"), saving: t("saving"), saved: t("savedNow"), error: t("saveFailed"), clean: "" }[state];
    if (text === undefined) throw new TypeError("Unknown form state: " + state);

    clearTimeout(savedTimers.get(form));
    status.dataset.state = form.dataset.formState = state;
    setText(status, message === undefined ? text : message);
    if (state === "saved" && message === undefined) {
      var savedAt = new Date();
      savedTimers.set(form, setTimeout(function () { setText(status, t("savedAt", formatTime(savedAt))); }, 60000));
    }
    if (state === "saved" || state === "clean") unsaved.delete(form);
    else unsaved.add(form);
    // Registered only while needed: a permanent beforeunload listener disables the back/forward cache.
    window[unsaved.size ? "addEventListener" : "removeEventListener"]("beforeunload", warnBeforeUnload);
    return status;
  }

  /* ---------- Navigation sheet ---------- */
  var openSheet = null; // { sheet, backdrop, returnTo }
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

  function triggersFor(sheet) {
    return sheet.id ? document.querySelectorAll('[aria-controls="' + CSS.escape(sheet.id) + '"]') : [];
  }

  function onSheetKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeNavSheet();
    } else if (event.key === "Tab") {
      var sheet = openSheet.sheet;
      var items = Array.from(sheet.querySelectorAll(FOCUSABLE)).filter(function (n) { return n.getClientRects().length; });
      var first = items[0], last = items[items.length - 1], active = document.activeElement;
      if (!first) event.preventDefault();
      else if (event.shiftKey && (active === first || active === sheet || !sheet.contains(active))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !sheet.contains(active))) { event.preventDefault(); first.focus(); }
    }
  }

  function openNavSheet(sheet, trigger) {
    sheet = sheet || document.querySelector(".blasto-nav-sheet");
    if (!sheet || openSheet) return;
    // A blurred top bar is a containing block for fixed children and would trap the sheet inside it.
    if (sheet.closest(".blasto-topbar, .blasto-header")) document.body.appendChild(sheet);
    var backdrop = document.querySelector(".blasto-nav-backdrop");
    if (!backdrop) {
      backdrop = el("div", "blasto-nav-backdrop");
      sheet.before(backdrop);
    }
    backdrop.onclick = closeNavSheet;
    openSheet = { sheet: sheet, backdrop: backdrop, returnTo: trigger || document.activeElement };
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.tabIndex = -1;
    sheet.hidden = backdrop.hidden = false;
    document.documentElement.classList.add("blasto-scroll-locked");
    document.addEventListener("keydown", onSheetKeydown);
    triggersFor(sheet).forEach(function (n) { n.setAttribute("aria-expanded", "true"); });
    sheet.focus({ preventScroll: true });
  }

  function closeNavSheet() {
    if (!openSheet) return;
    var current = openSheet;
    openSheet = null;
    current.sheet.hidden = current.backdrop.hidden = true;
    document.documentElement.classList.remove("blasto-scroll-locked");
    document.removeEventListener("keydown", onSheetKeydown);
    triggersFor(current.sheet).forEach(function (n) { n.setAttribute("aria-expanded", "false"); });
    if (current.returnTo && current.returnTo.isConnected) current.returnTo.focus({ preventScroll: true });
  }

  /** True for a normal click that should open an http(s) page in this tab. False for new tabs, downloads, "#" and other schemes. */
  function isSameTabNavigation(event, link) {
    if (event.defaultPrevented || event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    if (link.hasAttribute("download") || !/^(_self)?$/i.test(link.getAttribute("target") || "")) return false;
    var href = (link.getAttribute("href") || "").trim();
    return href !== "" && href.charAt(0) !== "#" && /^https?:/i.test(link.href);
  }

  /**
   * Closes the menu or sheet around a clicked link without losing the navigation. iPhone Safari drops the navigation when
   * its link is hidden during the click, so same-tab links are opened explicitly and everything else closes one task later.
   */
  function followLink(event, link, close) {
    if (event.defaultPrevented) { close(); return; } // the app handled this link itself
    var decide = null;
    if (isSameTabNavigation(event, link)) {
      // Decide at window, the last stop of the click, so React and document-level routers can still claim the link.
      decide = function (last) {
        if (last !== event) return;
        window.removeEventListener("click", decide);
        clearTimeout(timer);
        var claimed = event.defaultPrevented;
        event.preventDefault();
        close();
        if (!claimed) window.location.assign(link.href);
      };
      window.addEventListener("click", decide);
    }
    var timer = setTimeout(function () { // the browser's own action has started by now
      if (decide) window.removeEventListener("click", decide);
      close();
    }, 0);
  }

  /**
   * Wires a .blasto-nav-sheet to every [aria-controls="<sheet id>"]. Links, .nav-item and [data-blasto-nav-close] close it.
   * A tapped same-tab link always navigates, unless the app calls preventDefault() on the click.
   */
  function initNavSheet(sheet) {
    sheet = sheet || document.querySelector(".blasto-nav-sheet");
    if (!sheet || sheet.dataset.blastoReady) return;
    sheet.dataset.blastoReady = "true";
    sheet.hidden = true;
    var backdrop = document.querySelector(".blasto-nav-backdrop");
    if (backdrop) backdrop.hidden = true;
    triggersFor(sheet).forEach(function (trigger) {
      trigger.setAttribute("aria-expanded", "false");
      trigger.addEventListener("click", function () { openNavSheet(sheet, trigger); });
    });
    sheet.addEventListener("click", function (event) {
      var link = event.target.closest("a[href]");
      if (link) followLink(event, link, closeNavSheet);
      else if (event.target.closest(".nav-item, .blasto-app-item, [data-blasto-nav-close]")) closeNavSheet();
    });
  }

  /* ---------- App switcher: contracts/app-switcher-v1.json ---------- */
  var APP_SWITCHER_ORDER = ["command-center", "core", "vibe", "pulse", "bots", "admin"];
  // Mirrors the contract's names, uri_scheme and descriptions. host is the first label of the app's public hostname.
  var APP_CATALOG = {
    "command-center": {
      name: "Command Center", host: "command", uri_scheme: "blasto-command-center://",
      en: "Manage everything in one place", es: "Administre todo en un solo lugar"
    },
    core: {
      name: "Blasto Core", host: "core", uri_scheme: null,
      en: "Settings and connections", es: "Configuración y conexiones"
    },
    vibe: {
      name: "Blasto Vibe", host: "vibe", uri_scheme: "blasto-vibe://",
      en: "Build software with AI", es: "Cree software con IA"
    },
    pulse: {
      name: "Blasto Pulse", host: "pulse", uri_scheme: "blasto-pulse://",
      en: "Find problems worth solving", es: "Encuentre problemas por resolver"
    },
    bots: {
      name: "Blasto Bots", host: "bots", uri_scheme: "blasto-bots://",
      en: "Create bots that help your team", es: "Cree bots que ayuden a su equipo"
    },
    admin: {
      name: "Blasto Admin", host: "admin", uri_scheme: null,
      en: "Manage licenses and billing", es: "Administre licencias y facturación"
    }
  };

  function catalogEntry(id) { return APP_SWITCHER_ORDER.indexOf(id) < 0 ? null : APP_CATALOG[id]; }
  function hostnameOf(opts) {
    var host = opts.hostname === undefined ? (window.location && window.location.hostname) : opts.hostname;
    return String(host || "").toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  }

  /**
   * The full app list for signed-out pages and failed or missing entitlement responses. Development hosts
   * (*.dev.blasto.dev) link to development; every other host links to production.
   * opts: hostname (this page), includeAdmin (true; only an explicit false drops Admin), lang
   */
  function getDefaultApps(opts) {
    opts = opts || {};
    var domain = /(^|\.)dev\.blasto\.dev$/.test(hostnameOf(opts)) ? "dev.blasto.dev" : "blasto.dev";
    var ids = APP_SWITCHER_ORDER.filter(function (id) { return id !== "admin" || opts.includeAdmin !== false; });
    return sortSwitcherApps(ids.map(function (id) {
      var entry = APP_CATALOG[id];
      return { id: id, name: entry.name, icon_key: id, web_url: "https://" + entry.host + "." + domain, uri_scheme: entry.uri_scheme, sso_handoff: true };
    }), opts);
  }

  /**
   * Returns copies in canonical order, one per id, with unknown ids last. Fills in a missing name, icon_key,
   * descriptions ({ en, es }) and description (the text for opts.lang or the page language).
   */
  function sortSwitcherApps(apps, opts) {
    var language = locale(opts && opts.lang);
    var seen = {};
    var rank = function (app) { var i = APP_SWITCHER_ORDER.indexOf(app.id); return i < 0 ? APP_SWITCHER_ORDER.length : i; };
    return Array.from(apps || []).filter(function (app) {
      if (!app || !app.id || seen["$" + app.id]) return false;
      return (seen["$" + app.id] = true);
    }).map(function (app) {
      var entry = catalogEntry(app.id) || { name: app.id, en: "", es: "" };
      var own = app.descriptions || app.description; // a plain string is already in the reader's language
      if (typeof own === "string" && own) own = { en: own, es: own };
      own = own || {};
      var descriptions = { en: own.en || entry.en, es: own.es || entry.es };
      return Object.assign({}, app, {
        name: app.name || entry.name, icon_key: app.icon_key || app.id,
        description: descriptions[language], descriptions: descriptions
      });
    }).sort(function (a, b) { return rank(a) - rank(b); });
  }

  /** The app this page belongs to: opts.currentApp, then <html data-module>, then the hostname. */
  function currentAppId(opts) {
    var pageModule = document && document.documentElement.getAttribute("data-module");
    if (opts.currentApp || catalogEntry(pageModule)) return opts.currentApp || pageModule;
    var match = hostnameOf(opts).match(/^([a-z]+)\.(dev\.)?blasto\.dev$/);
    return (match && APP_SWITCHER_ORDER.filter(function (id) { return APP_CATALOG[id].host === match[1]; })[0]) || "";
  }

  function svgIcon(className, size, children) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    var add = function (node, attributes) {
      Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); });
      return node;
    };
    add(svg, { "class": className, viewBox: "0 0 18 18", width: size, height: size, "aria-hidden": "true", focusable: "false" });
    children.forEach(function (child) { svg.appendChild(add(document.createElementNS(ns, child[0]), child[1])); });
    return svg;
  }
  function gridIcon() {
    var dots = [];
    [3, 9, 15].forEach(function (y) {
      [3, 9, 15].forEach(function (x) { dots.push(["circle", { cx: x, cy: y, r: 1.6, fill: "currentColor" }]); });
    });
    return svgIcon("blasto-app-grid", 18, dots);
  }

  // Same origin rule as the contract: HTTPS, or HTTP on this computer only.
  function safeAppUrl(url) { return /^(https:\/\/[^/?#@\s]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)(\/|$)/i.test(url || ""); }

  /** The list to show: usable apps in canonical order, or the full default list when the host has none. */
  function switcherApps(apps, opts) {
    var current = currentAppId(opts);
    var usable = sortSwitcherApps(apps, opts).filter(function (app) { return app.id === current || safeAppUrl(app.web_url); });
    return usable.length ? usable : getDefaultApps(opts);
  }

  /**
   * Replaces the content of container with the app list and returns its rows. The desktop menu and the navigation sheet share it.
   * apps: entitled_apps from the server; empty or missing shows getDefaultApps(opts).
   * opts: currentApp, lang, hostname, includeAdmin, iconBase ("/repo-icons/"), iconUrl(app), heading (true), menu (true inside role="menu")
   */
  function renderSwitcherItems(container, apps, opts) {
    opts = opts || {};
    var current = currentAppId(opts);
    var rows = switcherApps(apps, opts).map(function (app) {
      var isCurrent = app.id === current;
      var row = el("a", "blasto-app-item");
      if (safeAppUrl(app.web_url)) row.setAttribute("href", app.web_url);
      row.setAttribute("data-blasto-app", app.id);
      if (opts.menu) {
        row.setAttribute("role", "menuitem");
        row.setAttribute("tabindex", "-1");
      }
      var icon = el("img", "blasto-app-item-icon");
      icon.setAttribute("src", opts.iconUrl ? opts.iconUrl(app) : (opts.iconBase || "/repo-icons/") + encodeURIComponent(app.icon_key) + ".svg");
      icon.setAttribute("alt", "");
      icon.setAttribute("width", "24");
      icon.setAttribute("height", "24");
      var copy = el("span", "blasto-app-item-copy");
      copy.appendChild(el("span", "blasto-app-item-name", app.name));
      copy.appendChild(el("span", "blasto-app-item-desc", app.description));
      row.append(icon, copy);
      if (isCurrent) {
        row.setAttribute("aria-current", "page");
        var check = el("span", "blasto-app-item-check");
        check.append(
          svgIcon("blasto-app-check", 18, [["path", { d: "M3.5 9.5l3.5 3.5 7.5-8", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }]]),
          el("span", "blasto-sr-only", t("currentApp", undefined, opts.lang)));
        row.appendChild(check);
        row.addEventListener("click", function (event) { // already here: close the list without reloading
          if (isSameTabNavigation(event, row)) event.preventDefault();
        });
      }
      return row;
    });
    container.classList.add("blasto-app-list");
    container.setAttribute("role", opts.menu ? "menu" : "group");
    container.setAttribute("aria-label", t("yourApps", undefined, opts.lang));
    var nodes = rows;
    if (opts.heading !== false) {
      var heading = el("div", "blasto-app-heading", t("yourApps", undefined, opts.lang));
      heading.setAttribute("aria-hidden", "true"); // the container already carries this label
      nodes = [heading].concat(rows);
    }
    container.replaceChildren.apply(container, nodes);
    return rows;
  }

  var switchers = new WeakMap(); // trigger -> controller
  var switcherCount = 0;

  function findAll(target, fallback) {
    if (target === null) return [];
    if (!target || typeof target === "string") return Array.from(document.querySelectorAll(target || fallback));
    return target.nodeType ? [target] : Array.from(target);
  }

  /**
   * Wires the 9-dot button, its menu and the app list in the mobile navigation sheet. Call it again, or call update(), when
   * the apps or the language change.
   * opts: trigger ("[data-blasto-app-switcher]"), menu (created after the trigger when missing),
   *       navList ("[data-blasto-app-list]", null for none), apps, plus every renderSwitcherItems option except menu
   * Returns { open(), close(), toggle(), update(patch), destroy(), apps, menu }, or null without a trigger or list.
   * One entitled app hides the button and the lists, as the contract requires. No apps at all shows the full default list.
   */
  function initAppSwitcher(opts) {
    opts = Object.assign({}, opts);
    var trigger = findAll(opts.trigger, "[data-blasto-app-switcher]")[0] || null;
    var lists = findAll(opts.navList, "[data-blasto-app-list]");
    if (!trigger && !lists.length) return null;
    if (trigger && switchers.has(trigger)) switchers.get(trigger).destroy();

    var menu = null, createdMenu = false, ownLabel = false, rows = [];
    if (trigger) {
      menu = findAll(opts.menu || null)[0] || document.getElementById(trigger.getAttribute("aria-controls") || "");
      if (!menu) {
        createdMenu = true;
        menu = el("div");
        trigger.insertAdjacentElement("afterend", menu);
      }
      if (!menu.id) menu.id = "blasto-app-menu-" + (++switcherCount);
      menu.classList.add("blasto-app-menu");
      menu.hidden = true;
      if (!trigger.firstElementChild && !trigger.textContent.trim()) trigger.appendChild(gridIcon());
      ownLabel = !trigger.hasAttribute("aria-label") && !trigger.hasAttribute("aria-labelledby");
      trigger.setAttribute("aria-haspopup", "menu");
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-controls", menu.id);
      trigger.addEventListener("click", toggle);
      trigger.addEventListener("keydown", onTriggerKeydown);
      menu.addEventListener("click", onMenuClick);
    }

    function isOpen() { return !!menu && !menu.hidden; }
    function open(index) {
      if (!menu || trigger.hidden || isOpen()) return;
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      document.addEventListener("keydown", onKeydown);
      document.addEventListener("click", onOutside, true);
      document.addEventListener("pointerdown", onOutside, true);
      rows[index === -1 ? rows.length - 1 : 0].focus({ preventScroll: true });
    }
    function close() {
      if (!isOpen()) return;
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      document.removeEventListener("keydown", onKeydown);
      document.removeEventListener("click", onOutside, true);
      document.removeEventListener("pointerdown", onOutside, true);
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }
    function toggle() { if (isOpen()) close(); else open(); }
    function onTriggerKeydown(event) {
      if (isOpen() || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
      event.preventDefault();
      open(event.key === "ArrowUp" ? -1 : 0);
    }
    function onMenuClick(event) {
      var link = event.target.closest("a[href]");
      if (link) followLink(event, link, close);
      else if (event.target.closest(".blasto-app-item")) close();
    }
    function onOutside(event) {
      // iPhone Safari sends no click for a tap on plain page content, so touch closes on pointerdown.
      if (event.type === "pointerdown" && event.pointerType !== "touch") return;
      if (!menu.contains(event.target) && !trigger.contains(event.target)) close();
    }
    function onKeydown(event) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") { event.preventDefault(); close(); return; }
      if (!menu.contains(event.target) && !trigger.contains(event.target)) return;
      if (event.key === "Tab") { close(); return; } // focus is back on the trigger, and Tab moves on from there
      var index = rows.indexOf(document.activeElement);
      var last = rows.length - 1;
      var next = {
        ArrowDown: index >= last ? 0 : index + 1, ArrowUp: index <= 0 ? last : index - 1, Home: 0, End: last
      }[event.key];
      if (next !== undefined) {
        event.preventDefault();
        rows[next].focus();
      } else if (event.key === " " && index >= 0) { // links open on Enter only; a menu item also opens on Space
        event.preventDefault();
        rows[index].click();
      }
    }

    var controller = {
      menu: menu, apps: [], open: function () { open(); }, close: close, toggle: toggle,
      update: function (patch) {
        Object.assign(opts, patch);
        close();
        controller.apps = switcherApps(opts.apps, opts);
        var collapsed = controller.apps.length < 2;
        lists.forEach(function (list) {
          list.hidden = collapsed;
          renderSwitcherItems(list, controller.apps, Object.assign({}, opts, { menu: false }));
        });
        if (trigger) {
          trigger.hidden = collapsed;
          if (ownLabel) trigger.setAttribute("aria-label", t("switchApp", undefined, opts.lang));
          rows = renderSwitcherItems(menu, controller.apps, Object.assign({}, opts, { menu: true }));
        }
        return controller;
      },
      destroy: function () {
        close();
        lists.forEach(function (list) { list.replaceChildren(); });
        if (!trigger) return;
        trigger.removeEventListener("click", toggle);
        trigger.removeEventListener("keydown", onTriggerKeydown);
        menu.removeEventListener("click", onMenuClick);
        if (createdMenu) { menu.remove(); trigger.removeAttribute("aria-controls"); }
        else menu.replaceChildren();
        if (ownLabel) trigger.removeAttribute("aria-label");
        switchers.delete(trigger);
      }
    };
    if (trigger) switchers.set(trigger, controller);
    return controller.update();
  }

  /* ---------- Status strip ---------- */
  var KINDS = ["success", "warning", "danger", "info", "queued", "neutral"];
  var stripStates = new WeakMap();

  /**
   * statusStrip.create(container, state) -> element; statusStrip.update(element, patch) merges into the current state.
   * state: { kind, label, summary, timestamp, progress: true | 0-100 | { value, max } | null, action: { label, onClick } | null }
   */
  var statusStrip = {
    create: function (container, state) {
      var strip = el("div", "status-strip");
      if (container) container.appendChild(strip);
      return statusStrip.update(strip, state);
    },
    get: function (strip) { return Object.assign({}, stripStates.get(strip)); },
    update: function (strip, patch) {
      var state = Object.assign({ kind: "neutral", label: "", summary: "" }, stripStates.get(strip), patch);
      if (state.kind === "error") state.kind = "danger";
      if (KINDS.indexOf(state.kind) < 0) state.kind = "neutral";
      stripStates.set(strip, state);

      var refs = strip.blastoRefs;
      if (!refs) {
        refs = strip.blastoRefs = { badge: el("span"), progress: el("progress"), summary: el("span", "status-strip-summary"), action: el("button", "link-btn") };
        refs.action.addEventListener("click", function () {
          var action = stripStates.get(strip).action;
          if (action) action.onClick();
        });
        strip.replaceChildren(refs.badge, refs.progress, refs.summary, refs.action);
      }
      // Touch only what changed, so 5-second polling does not re-announce an unchanged strip.
      var role = state.kind === "danger" ? "alert" : "status";
      if (strip.getAttribute("role") !== role) strip.setAttribute("role", role);
      strip.dataset.kind = state.kind;
      refs.badge.className = "pill pill-" + state.kind;
      setText(refs.badge, state.label);
      refs.badge.hidden = !state.label;
      setText(refs.summary, [state.summary, state.timestamp ? formatTime(state.timestamp) : ""].filter(Boolean).join(" · "));

      var progress = state.progress;
      refs.progress.hidden = progress === undefined || progress === null || progress === false;
      if (!refs.progress.hidden) {
        refs.progress.setAttribute("aria-label", state.label || t("status"));
        if (progress === true) refs.progress.removeAttribute("value");
        else {
          refs.progress.max = progress.max || 100;
          refs.progress.value = typeof progress === "number" ? progress : progress.value;
        }
      }
      refs.action.hidden = !state.action;
      setText(refs.action, state.action ? state.action.label : "");
      return strip;
    }
  };

  /* ---------- Markdown: a safe GFM subset, rendered to an HTML string ---------- */
  // Every character of the input is escaped before it reaches the output, and tags and attributes are only ever written
  // here, so the result is safe for innerHTML. Each pass is linear, because a streaming reply is rendered again on every chunk.
  var MD_MAX_DEPTH = 16; // nested quotes and lists; anything deeper is shown as text
  var MD_MAX_PADDING = 64; // columns filled in on a short table row
  var MD_FENCE = /^(?:(`{3,})([^`]*)|(~{3,})(.*))$/;
  var MD_HEADING = /^(#{1,6})(?:[ \t]|$)/;
  var MD_PUNCTUATION = /[\p{P}\p{S}]/u;
  var MD_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

  function escapeHtml(text) { return text.replace(/[&<>"']/g, function (ch) { return MD_ESCAPES[ch]; }); }
  function isBlank(line) { return !line.trim(); }

  /** https:, http:, mailto: and same-site /paths only. Browsers drop tabs and read \ as /, so both are refused. */
  function safeLinkUrl(url) {
    return !/[\u0000-\u0020\u007f-\u009f\\\s]/.test(url) && /^(?:https?:\/\/[^/?#]|mailto:[^?]|\/(?!\/))/i.test(url);
  }

  /** Reads "(url "title")" from the opening parenthesis. Returns { url, title, end }, or null while it is incomplete. */
  function linkTarget(src, i) {
    var url = "", title = "", depth = 0, ch;
    function skipSpace() { while (/[ \t\n]/.test(src.charAt(i))) i++; }
    i++;
    skipSpace();
    if (src[i] === "<") {
      for (i++; src[i] !== ">"; i++) {
        if (i >= src.length || src[i] === "<" || src[i] === "\n") return null;
        url += src[i];
      }
      i++;
    } else {
      for (; i < src.length && !/\s/.test(src[i]); i++) {
        ch = src[i];
        if (ch === "\\" && /[!-/:-@[-`{-~]/.test(src.charAt(i + 1))) ch = src[++i];
        else if (ch === "(" && ++depth > 32) return null;
        else if (ch === ")" && --depth < 0) break;
        url += ch;
      }
    }
    var afterUrl = i;
    skipSpace();
    var quote = { '"': '"', "'": "'", "(": ")" }[src[i]];
    if (quote && i > afterUrl) {
      for (i++; src[i] !== quote; i++) {
        if (i >= src.length) return null;
        if (src[i] === "\\" && src[i + 1] === quote) i++;
        title += src[i];
      }
      i++;
      skipSpace();
    }
    return src[i] === ")" ? { url: url, title: title, end: i + 1 } : null;
  }

  function linkHtml(target, label) {
    if (!safeLinkUrl(target.url)) return label;
    return '<a href="' + escapeHtml(target.url) + '"' + (target.title ? ' title="' + escapeHtml(target.title) + '"' : "") +
      (/^http/i.test(target.url) ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + (label || escapeHtml(target.url)) + "</a>";
  }

  /** Pairs *, _ and ~~ runs and joins the nodes. A run without a partner stays visible as typed, so tags always balance. */
  function joinEmphasis(nodes) {
    var openers = [], bottom = {};
    nodes.forEach(function (run, index) {
      if (typeof run === "string") return;
      run.index = index;
      var key = run.ch + run.open + (run.size % 3);
      while (run.close && run.left) {
        var at = openers.length - 1;
        for (; at >= 0 && openers[at].index >= (bottom[key] || 0); at--) {
          var other = openers[at];
          var mismatch = run.ch !== "~" && (other.close || run.open) && (other.size + run.size) % 3 === 0 && run.size % 3 !== 0;
          if (other.ch === run.ch && !mismatch) break;
        }
        if (at < 0 || openers[at].index < (bottom[key] || 0)) { bottom[key] = index; break; }
        var opener = openers[at];
        var count = opener.left > 1 && run.left > 1 ? 2 : 1;
        var tag = run.ch === "~" ? "del" : count === 2 ? "strong" : "em";
        opener.after = "<" + tag + ">" + opener.after;
        run.before += "</" + tag + ">";
        opener.left -= count;
        run.left -= count;
        openers.length = opener.left ? at + 1 : at;
      }
      if (run.open && run.left) openers.push(run);
    });
    return nodes.map(function (node) {
      return typeof node === "string" ? node : node.before + node.ch.repeat(node.left) + node.after;
    }).join("");
  }

  function renderInline(src) {
    var nodes = [], brackets = [], text = "", i = 0, lastTicks = null;
    function flush() { if (text) nodes.push(escapeHtml(text)); text = ""; }
    function push(node) { flush(); nodes.push(node); }
    function runEnd(ch) { var end = i; while (src[end] === ch) end++; return end; }

    while (i < src.length) {
      var ch = src[i], end;
      if (ch === "\\") {
        var next = src.charAt(i + 1);
        if (next === "\n") push("<br>");
        else text += /[!-/:-@[-`{-~]/.test(next) ? next : ch + next;
        i += 2;
      } else if (ch === "\n") {
        if (/ {2}$/.test(src.slice(Math.max(0, i - 2), i))) push("<br>");
        text += "\n";
        i++;
      } else if (ch === "`") {
        end = runEnd(ch);
        if (!lastTicks) { // the last run of each length, so an unclosed run never scans the rest of the text
          lastTicks = {};
          src.replace(/`+/g, function (ticks, at) { lastTicks[ticks.length] = at; });
        }
        var size = end - i, close = end;
        if (lastTicks[size] > i) {
          for (;;) {
            close = src.indexOf("`", close);
            var closeEnd = close;
            while (src[closeEnd] === "`") closeEnd++;
            if (closeEnd - close === size) break;
            close = closeEnd;
          }
          var code = src.slice(end, close).replace(/\n/g, " ");
          if (code[0] === " " && code[code.length - 1] === " " && !isBlank(code)) code = code.slice(1, -1);
          push("<code>" + escapeHtml(code) + "</code>");
          i = close + size;
        } else {
          text += src.slice(i, end);
          i = end;
        }
      } else if (ch === "*" || ch === "_" || ch === "~") {
        end = runEnd(ch);
        var before = src.charAt(i - 1), after = src.charAt(end);
        var spaceBefore = !before.trim(), spaceAfter = !after.trim();
        var punctBefore = MD_PUNCTUATION.test(before), punctAfter = MD_PUNCTUATION.test(after);
        var left = !spaceAfter && (!punctAfter || spaceBefore || punctBefore);
        var right = !spaceBefore && (!punctBefore || spaceAfter || punctAfter);
        if ((ch === "~" && end - i !== 2) || (!left && !right)) text += src.slice(i, end);
        else {
          push({
            ch: ch, size: end - i, left: end - i, before: "", after: "",
            open: left && (ch !== "_" || !right || punctBefore), // snake_case_names stay as they are
            close: right && (ch !== "_" || !left || punctAfter)
          });
        }
        i = end;
      } else if (ch === "[" || (ch === "!" && src[i + 1] === "[")) {
        flush();
        brackets.push({ at: nodes.length, image: ch === "!" });
        nodes.push(ch === "!" ? "![" : "[");
        i += ch === "!" ? 2 : 1;
      } else if (ch === "]" && brackets.length) {
        flush();
        var bracket = brackets.pop();
        var target = src[i + 1] === "(" ? linkTarget(src, i + 1) : null;
        if (target) {
          var label = joinEmphasis(nodes.splice(bracket.at).slice(1));
          // Images are never loaded: a remote image would report the reader to its host. They become plain links.
          if (bracket.image && brackets.length) nodes.push(label);
          else {
            nodes.push(linkHtml(target, label));
            brackets = []; // links do not nest
          }
          i = target.end;
        } else {
          text += "]";
          i++;
        }
      } else {
        text += ch;
        i++;
      }
    }
    flush();
    return joinEmphasis(nodes);
  }

  /** Width of the leading whitespace, with tab stops every 4 columns. */
  function indentOf(line) {
    var width = 0;
    for (var i = 0; line[i] === " " || line[i] === "\t"; i++) width += line[i] === "\t" ? 4 - width % 4 : 1;
    return width;
  }
  function dedent(line, columns) {
    var width = indentOf(line);
    return " ".repeat(Math.max(0, Math.min(width, width - columns))) + line.replace(/^[ \t]+/, "");
  }
  function isRule(line) {
    var marks = line.replace(/[ \t]/g, "");
    return marks.length > 2 && /^(?:-+|\*+|_+)$/.test(marks);
  }
  function listMarker(line) {
    var match = /^[ \t]*([-*+]|\d{1,9}[.)])(?=[ \t]|$)/.exec(line);
    if (!match || isRule(line)) return null;
    var rest = line.slice(match[0].length), gap = indentOf(rest), indent = indentOf(line), mark = match[1];
    return {
      type: mark[mark.length - 1], ordered: mark.length > 1, start: parseInt(mark, 10), indent: indent,
      offset: indent + mark.length + (isBlank(rest) || gap > 4 ? 1 : gap), text: rest.trim() ? rest.replace(/^[ \t]+/, "") : ""
    };
  }
  function fenceMatch(line) { // four or more columns of indentation make a fence plain text
    return indentOf(line) < 4 ? MD_FENCE.exec(line.trim()) : null;
  }
  function fenceAfter(line, fence) { // the code fence still open after this line, or null
    var match = fenceMatch(line);
    if (!match) return fence;
    var marks = match[1] || match[3];
    if (!fence) return marks;
    return marks[0] === fence[0] && marks.length >= fence.length && !(match[2] || match[4]) ? null : fence;
  }
  /** Follows the open code fence through the lines of a list item or quote, measuring indentation from the nested list item it is in. */
  function fenceTracker() {
    var fence = null, offset = 0;
    return function (line) {
      var marker = fence ? null : listMarker(line);
      if (marker) offset = marker.offset;
      else if (!fence && !isBlank(line)) offset = Math.min(offset, indentOf(line));
      return (fence = fenceAfter(marker ? marker.text : dedent(line, offset), fence));
    };
  }
  function startsBlock(line) { // can interrupt a paragraph
    if (fenceMatch(line)) return true;
    line = line.trim();
    if (line[0] === ">" || MD_HEADING.test(line) || isRule(line)) return true;
    var marker = listMarker(line);
    return !!marker && !!marker.text && (!marker.ordered || marker.start === 1);
  }
  /** A line without its > or indentation still belongs to the paragraph above it. */
  function continuesParagraph(previous, line) {
    if (fenceMatch(previous)) return false;
    previous = previous.trim();
    return !!previous && previous[0] !== "|" && !MD_HEADING.test(previous) && !isRule(previous) &&
      !startsBlock(line) && !listMarker(line);
  }

  function splitRow(line) {
    var cells = [], cell = "", i = 0;
    line = line.trim();
    if (line[0] === "|") i = 1;
    for (; i < line.length; i++) {
      if (line[i] === "\\" && line[i + 1] === "|") { cell += "|"; i++; }
      else if (line[i] === "|") { cells.push(cell.trim()); cell = ""; }
      else cell += line[i];
    }
    if (cell.trim() || !cells.length) cells.push(cell.trim());
    return cells;
  }
  /** { head, align } when a table starts at line i. A separator row that is still arriving on the last line counts. */
  function tableAt(lines, i) {
    var rule = (lines[i + 1] || "").trim();
    if (lines[i].indexOf("|") < 0 || rule.indexOf("|") < 0 || !/^[|:\- \t]+$/.test(rule)) return null;
    var head = splitRow(lines[i]), cells = splitRow(rule);
    var complete = cells.length === head.length && cells.every(function (cell) { return /^:?-+:?$/.test(cell); });
    var arriving = i + 2 === lines.length && rule[0] === "|" && cells.length <= head.length &&
      cells.every(function (cell) { return /^:?-*:?$/.test(cell); });
    if (!complete && !arriving) return null;
    return {
      head: head,
      align: cells.map(function (cell) {
        var end = cell.length > 1 && cell[cell.length - 1] === ":";
        return cell[0] === ":" ? (end ? "center" : "left") : end ? "right" : "";
      })
    };
  }
  function rowHtml(cells, table, tag) {
    var html = "<tr>", width = Math.min(cells.length, table.head.length);
    for (var i = 0; i < width || (i < table.head.length && i < MD_MAX_PADDING); i++) {
      html += "<" + tag + (table.align[i] ? ' class="blasto-md-' + table.align[i] + '"' : "") + ">" + renderInline(cells[i] || "") + "</" + tag + ">";
    }
    return html + "</tr>";
  }

  function headingHtml(line) {
    var level = MD_HEADING.exec(line)[1].length;
    var text = line.slice(level).trim(), end = text.length;
    while (text[end - 1] === "#") end--; // optional closing marks: ## Title ##
    if (!end || /[ \t]/.test(text[end - 1])) text = text.slice(0, end).trim();
    return "<h" + level + ">" + renderInline(text) + "</h" + level + ">";
  }

  /** tight: paragraphs inside a compact list item get no <p>. */
  function renderBlocks(lines, depth, tight) {
    var html = "", i = 0;

    function quote() {
      var body = [], fence = null, track = fenceTracker();
      for (; i < lines.length; i++) {
        var line = lines[i];
        if (line.trim()[0] === ">") line = line.replace(/^[ \t]*>[ \t]?/, "");
        else if (fence || !continuesParagraph(body[body.length - 1], line)) break;
        fence = track(line);
        body.push(line);
      }
      return "<blockquote>" + renderBlocks(body, depth + 1) + "</blockquote>";
    }

    function list(first) {
      var items = [], loose = false, gap = false, marker = first;
      while (marker && marker.type === first.type) {
        if (gap) loose = true;
        var item = [marker.text], offset = marker.offset, track = fenceTracker(), fence = track(marker.text);
        for (i++; i < lines.length; i++) {
          var line = lines[i], indent = indentOf(line), previous = item[item.length - 1], body;
          if (isBlank(line)) body = "";
          else if (indent >= offset) {
            body = dedent(line, offset);
            if (!fence && item.length > 1 && !previous && !indentOf(body) && !listMarker(body)) loose = true;
          } else if (!fence && indent >= marker.indent + 2 && listMarker(line)) { // "1. a" with a sublist indented by only 2
            offset = indent;
            body = dedent(line, indent);
          } else if (!fence && continuesParagraph(previous, line)) body = line;
          else break;
          fence = track(body);
          item.push(body);
        }
        for (gap = false; item.length > 1 && !item[item.length - 1]; gap = true) item.pop();
        items.push(item);
        marker = i < lines.length ? listMarker(lines[i]) : null;
      }
      var tag = first.ordered ? "ol" : "ul";
      return "<" + tag + (first.ordered && first.start !== 1 ? ' start="' + first.start + '"' : "") + ">" + items.map(function (item) {
        return "<li>" + renderBlocks(item, depth + 1, !loose) + "</li>";
      }).join("") + "</" + tag + ">";
    }

    function fencedCode(match) { // an unclosed fence runs to the end, so code shows up while it streams in
      var fence = match[1] || match[3], indent = indentOf(lines[i]), code = "";
      var language = /^[\w+#.-]*/.exec((match[2] || match[4] || "").trim())[0];
      for (i++; i < lines.length; i++) {
        if (!fenceAfter(lines[i], fence)) { i++; break; }
        code += (indent ? dedentCode(lines[i], indent) : lines[i]) + "\n";
      }
      return '<pre tabindex="0"><code' + (language ? ' class="language-' + escapeHtml(language) + '"' : "") + ">" + escapeHtml(code) + "</code></pre>";
    }
    function dedentCode(line, indent) { return indentOf(line) ? dedent(line, indent) : line; }

    function tableHtml(table) {
      var rows = "";
      for (i += 2; i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i]); i++) rows += rowHtml(splitRow(lines[i]), table, "td");
      return '<div class="blasto-md-table" tabindex="0"><table><thead>' + rowHtml(table.head, table, "th") + "</thead>" +
        (rows ? "<tbody>" + rows + "</tbody>" : "") + "</table></div>";
    }

    function paragraph() {
      var text = [];
      do text.push(lines[i++].replace(/^[ \t]+/, ""));
      while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i]) && !tableAt(lines, i));
      var content = renderInline(text.join("\n").trim());
      return tight ? content : "<p>" + content + "</p>";
    }

    while (i < lines.length) {
      var line = lines[i].trim(), match, nested = depth < MD_MAX_DEPTH;
      if (!line) i++;
      else if ((match = fenceMatch(lines[i]))) html += fencedCode(match);
      else if (MD_HEADING.test(line)) { html += headingHtml(line); i++; }
      else if (isRule(line)) { html += "<hr>"; i++; }
      else if (nested && line[0] === ">") html += quote();
      else if (nested && (match = listMarker(lines[i]))) html += list(match);
      else if ((match = tableAt(lines, i))) html += tableHtml(match);
      else html += paragraph();
    }
    return html;
  }

  /**
   * Renders Markdown to an HTML string for innerHTML, wrapped in <div class="blasto-md">. Safe for untrusted and partial text.
   * Supports headings, bold, italic, strikethrough, code, fenced code, tables, lists, quotes, rules and links.
   * Raw HTML is shown as text. Links may use https:, http:, mailto: or a /path; any other link keeps only its label.
   * While a reply streams in, call it again with all the text so far.
   */
  function renderMarkdown(text) {
    var source = String(text === undefined || text === null ? "" : text).replace(/\r\n?/g, "\n").replace(/\u0000/g, "\uFFFD");
    return '<div class="blasto-md">' + renderBlocks(source.split("\n"), 0) + "</div>";
  }

  /* ---------- Theme: theme_preference = system | light | dark ---------- */
  var THEME_KEY = "blasto.theme_preference";
  var THEME_COOKIE = "blasto_theme_preference";
  var darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : { matches: false, addEventListener: function () {} };
  var onThemeChange = null;
  var themeReady = false;

  function normalizePreference(value) { return value === "light" || value === "dark" ? value : "system"; }

  /** Same lookup order as theme-head-snippet.html: cookie, then localStorage, then system. */
  function getPreference() {
    try {
      var match = document.cookie.match(/(?:^|; )blasto_theme_preference=(system|light|dark)/);
      return normalizePreference((match && match[1]) || localStorage.getItem(THEME_KEY));
    } catch (e) {
      return "system";
    }
  }

  function resolveTheme(pref) {
    pref = normalizePreference(pref === undefined ? getPreference() : pref);
    return pref === "system" ? (darkQuery.matches ? "dark" : "light") : pref;
  }

  /** Applies a preference to the page without storing it. */
  function applyTheme(pref) {
    pref = normalizePreference(pref === undefined ? getPreference() : pref);
    document.documentElement.setAttribute("data-theme", pref);
    syncThemeControls();
    var detail = { preference: pref, resolved: resolveTheme(pref) };
    document.dispatchEvent(new CustomEvent("blasto:themechange", { detail: detail }));
    return detail.resolved;
  }

  /** Stores and applies a preference. Calls initTheme's onChange (save to the Core profile) unless opts.notify is false. */
  function setPreference(pref, opts) {
    pref = normalizePreference(pref);
    var host = location.hostname;
    var cookie = THEME_COOKIE + "=" + pref + "; Path=/; Max-Age=31536000; SameSite=Lax";
    if (host === "blasto.dev" || host.endsWith(".blasto.dev")) cookie += "; Domain=.blasto.dev";
    if (location.protocol === "https:") cookie += "; Secure";
    try { document.cookie = cookie; } catch (e) { /* storage blocked */ }
    try { localStorage.setItem(THEME_KEY, pref); } catch (e) { /* storage blocked */ }
    var resolved = applyTheme(pref);
    if (onThemeChange && !(opts && opts.notify === false)) onThemeChange(pref, resolved);
    return resolved;
  }

  /** Fills empty [data-blasto-theme-control] elements and marks the active segment. Call after rendering a control late. */
  function syncThemeControls() {
    var pref = normalizePreference(document.documentElement.getAttribute("data-theme"));
    document.querySelectorAll("[data-blasto-theme-control]").forEach(function (control) {
      if (!control.querySelector("[data-blasto-theme-value]")) {
        control.classList.add("theme-segmented");
        ["system", "light", "dark"].forEach(function (value) {
          var button = el("button", "", t(value));
          button.dataset.blastoThemeValue = value;
          if (value === "system") {
            var current = el("small");
            current.dataset.blastoThemeCurrent = "";
            button.appendChild(current);
          }
          control.appendChild(button);
        });
      }
      if (!control.hasAttribute("role")) control.setAttribute("role", "group");
      if (!control.hasAttribute("aria-label") && !control.hasAttribute("aria-labelledby")) control.setAttribute("aria-label", t("theme"));
      control.querySelectorAll("[data-blasto-theme-value]").forEach(function (button) {
        button.setAttribute("aria-pressed", String(button.dataset.blastoThemeValue === pref));
      });
    });
    document.querySelectorAll("[data-blasto-theme-current]").forEach(function (node) { setText(node, t(resolveTheme("system"))); });
  }

  /**
   * opts.profilePreference: value from the signed-in Core profile; wins over the local cache and rewrites it.
   * opts.onChange(pref, resolved): called when the employee picks a theme; save it to the Core profile here.
   */
  function initTheme(opts) {
    opts = opts || {};
    if (opts.onChange) onThemeChange = opts.onChange;
    if (!themeReady) {
      themeReady = true;
      document.addEventListener("click", function (event) {
        var button = event.target.closest && event.target.closest("[data-blasto-theme-control] [data-blasto-theme-value]");
        if (button) setPreference(button.dataset.blastoThemeValue);
      });
      window.addEventListener("storage", function (event) {
        if (event.key === THEME_KEY) applyTheme(event.newValue);
      });
      darkQuery.addEventListener("change", function () {
        // CSS already follows the OS; this refreshes the "currently" label and tells native shells.
        applyTheme(document.documentElement.getAttribute("data-theme"));
      });
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", syncThemeControls);
    }
    return opts.profilePreference ? setPreference(opts.profilePreference, { notify: false }) : applyTheme();
  }

  /* ---------- Dev helper ---------- */
  /** Warns about elements that push the page wider than the viewport. Content inside its own scroller is ignored. */
  function checkOverflow() {
    var limit = window.innerWidth;
    var found = Array.from(document.body.querySelectorAll("*")).filter(function (node) {
      var rect = node.getBoundingClientRect();
      if (!rect.width || (rect.width <= limit && rect.right <= limit + 1)) return false;
      for (var p = node.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return false;
      }
      return true;
    });
    if (found.length) console.warn("[BlastoUI] " + found.length + " element(s) wider than " + limit + "px:", found);
    return found;
  }

  window.BlastoUI = {
    version: "2.2.0",
    runAction: runAction,
    toast: toast,
    setFormDirty: setFormDirty,
    hasUnsavedChanges: hasUnsavedChanges,
    initNavSheet: initNavSheet,
    openNavSheet: openNavSheet,
    closeNavSheet: closeNavSheet,
    isSameTabNavigation: isSameTabNavigation,
    APP_SWITCHER_ORDER: APP_SWITCHER_ORDER.slice(),
    getDefaultApps: getDefaultApps,
    sortSwitcherApps: sortSwitcherApps,
    renderSwitcherItems: renderSwitcherItems,
    initAppSwitcher: initAppSwitcher,
    statusStrip: statusStrip,
    renderMarkdown: renderMarkdown,
    getPreference: getPreference,
    setPreference: setPreference,
    resolveTheme: resolveTheme,
    applyTheme: applyTheme,
    initTheme: initTheme,
    syncThemeControls: syncThemeControls,
    setStrings: setStrings,
    checkOverflow: checkOverflow
  };
  if (commonJs) commonJs.exports = window.BlastoUI;
})(typeof window === "undefined" ? globalThis : window, typeof document === "undefined" ? null : document);
