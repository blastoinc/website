/*! Blasto UI 2.0.0: shared browser helpers. Vendored from blastoinc/branding/ui; do not edit copies.
    Classic script, no dependencies. Exposes window.BlastoUI. Pair with blasto-ui.css. */
(function (window, document) {
  "use strict";
  if (window.BlastoUI) return;

  /* ---------- Strings (formal usted in Spanish). Override with BlastoUI.setStrings({...}). ---------- */
  var STRINGS = {
    en: {
      working: "Working…", done: "Done", stillWorking: "Still working…", failed: "Something went wrong. Try again.",
      retry: "Retry", dismiss: "Dismiss", details: "Details", status: "Status", requestId: "Request ID",
      more: "+{n} more", close: "Close",
      dirty: "Unsaved changes", saving: "Saving…", savedNow: "Saved just now", savedAt: "Saved {time}", saveFailed: "Not saved",
      theme: "Theme", system: "System", light: "Light", dark: "Dark"
    },
    es: {
      working: "Procesando…", done: "Listo", stillWorking: "Todavía en curso…", failed: "Algo salió mal. Inténtelo de nuevo.",
      retry: "Reintentar", dismiss: "Descartar", details: "Detalles", status: "Estado", requestId: "ID de solicitud",
      more: "+{n} más", close: "Cerrar",
      dirty: "Cambios sin guardar", saving: "Guardando…", savedNow: "Guardado ahora mismo", savedAt: "Guardado a las {time}", saveFailed: "No se guardó",
      theme: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro"
    }
  };
  var overrides = {};

  function lang() { return document.documentElement.lang || "en"; }
  function t(key, value) {
    var base = /^es\b/i.test(lang()) ? STRINGS.es : STRINGS.en;
    var text = overrides[key] || base[key];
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
    if (sheet.closest(".blasto-topbar")) document.body.appendChild(sheet);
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

  /** Wires a .blasto-nav-sheet to every [aria-controls="<sheet id>"]. Links, .nav-item and [data-blasto-nav-close] close it. */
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
      if (event.target.closest("a[href], .nav-item, [data-blasto-nav-close]")) closeNavSheet();
    });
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

  /* ---------- Theme: theme_preference = system | light | dark ---------- */
  var THEME_KEY = "blasto.theme_preference";
  var THEME_COOKIE = "blasto_theme_preference";
  var darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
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
    version: "2.0.0",
    runAction: runAction,
    toast: toast,
    setFormDirty: setFormDirty,
    hasUnsavedChanges: hasUnsavedChanges,
    initNavSheet: initNavSheet,
    openNavSheet: openNavSheet,
    closeNavSheet: closeNavSheet,
    statusStrip: statusStrip,
    getPreference: getPreference,
    setPreference: setPreference,
    resolveTheme: resolveTheme,
    applyTheme: applyTheme,
    initTheme: initTheme,
    syncThemeControls: syncThemeControls,
    setStrings: setStrings,
    checkOverflow: checkOverflow
  };
})(window, document);
