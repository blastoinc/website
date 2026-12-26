// Click or tap a screenshot or content image to inspect it. Tiny icons, logos,
// decorative SVGs and images inside links or buttons stay as they are.
(function (window, document) {
  "use strict";
  if (window.BlastoLightbox) return;

  var STRINGS = {
    en: {
      close: "Close",
      "lightbox.dialog": "Image viewer",
      "lightbox.expand": "View larger image",
      "lightbox.expandNamed": "View larger image: {alt}",
      "lightbox.zoomIn": "Zoom in",
      "lightbox.zoomOut": "Zoom out"
    },
    es: {
      close: "Cerrar",
      "lightbox.dialog": "Visor de imagen",
      "lightbox.expand": "Ver la imagen más grande",
      "lightbox.expandNamed": "Ver la imagen más grande: {alt}",
      "lightbox.zoomIn": "Ampliar",
      "lightbox.zoomOut": "Reducir"
    }
  };

  var MIN_SCALE = 1;
  var MAX_SCALE = 4;
  var ZOOM_STEP = 2.5;
  var SWIPE_CLOSE = 88;
  var DOUBLE_MS = 320;
  var DOUBLE_PX = 28;

  var root;
  var dialog;
  var stage;
  var photo;
  var caption;
  var closeBtn;
  var zoomBtn;
  var opener;
  var scale = 1;
  var tx = 0;
  var ty = 0;
  var dragging = false;
  var lastX = 0;
  var lastY = 0;
  var startX = 0;
  var startY = 0;
  var startTy = 0;
  var pinchStart = 0;
  var pinchScale = 1;
  var pointers = new Map();
  var lastTap = 0;
  var lastTapX = 0;
  var lastTapY = 0;
  var closing = false;
  var scrollY = 0;

  function lang() {
    return /^es\b/i.test(document.documentElement.lang || "") ? "es" : "en";
  }
  function t(key, alt) {
    var text = STRINGS[lang()][key] || STRINGS.en[key] || key;
    return alt === undefined ? text : text.replace("{alt}", alt);
  }
  function reduceMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function srcOf(img) {
    return img.currentSrc || img.getAttribute("src") || "";
  }
  function tiny(img) {
    var w = Number(img.getAttribute("width")) || img.clientWidth || 0;
    var h = Number(img.getAttribute("height")) || img.clientHeight || 0;
    return (w > 0 && w <= 64) || (h > 0 && h <= 64);
  }
  function eligible(img) {
    if (!(img instanceof HTMLImageElement)) return false;
    if (img.closest("a, button, [role='button'], .lightbox, .wordmark, .tour-bar")) return false;
    if (img.hasAttribute("data-no-lightbox")) return false;
    var src = srcOf(img);
    if (!src || /\.svg(?:$|[?#])/i.test(src)) return false;
    if (tiny(img)) return false;
    return true;
  }
  function captionOf(img) {
    var figure = img.closest("figure");
    var figcaption = figure && figure.querySelector("figcaption");
    var text = figcaption ? figcaption.textContent.trim() : "";
    if (text) return text;
    return (img.getAttribute("alt") || "").trim();
  }
  function expandLabel(img) {
    var alt = (img.getAttribute("alt") || "").trim();
    return alt ? t("lightbox.expandNamed", alt) : t("lightbox.expand");
  }

  function hintIcon() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5");
    svg.appendChild(path);
    return svg;
  }

  function prepare(img) {
    if (img.dataset.lightboxReady === "true" || !eligible(img)) return;
    img.dataset.lightboxReady = "true";
    img.classList.add("lightbox-ready");
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute("aria-haspopup", "dialog");
    img.setAttribute("aria-label", expandLabel(img));
    var frame = document.createElement("span");
    frame.className = "lightbox-frame";
    img.parentNode.insertBefore(frame, img);
    frame.appendChild(img);
    var hint = document.createElement("span");
    hint.className = "lightbox-hint";
    hint.setAttribute("aria-hidden", "true");
    hint.appendChild(hintIcon());
    frame.appendChild(hint);
  }

  function scan(scope) {
    var images = (scope || document).querySelectorAll("img");
    for (var i = 0; i < images.length; i++) prepare(images[i]);
  }

  function ensure() {
    if (root) return;
    root = document.createElement("div");
    root.className = "lightbox";
    root.hidden = true;
    var backdrop = document.createElement("div");
    backdrop.className = "lightbox-backdrop";
    dialog = document.createElement("div");
    dialog.className = "lightbox-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "lightbox-close";
    zoomBtn = document.createElement("button");
    zoomBtn.type = "button";
    zoomBtn.className = "lightbox-zoom";
    stage = document.createElement("div");
    stage.className = "lightbox-stage";
    photo = document.createElement("img");
    photo.className = "lightbox-photo";
    photo.alt = "";
    photo.setAttribute("data-no-lightbox", "");
    caption = document.createElement("p");
    caption.className = "lightbox-caption";
    stage.appendChild(photo);
    dialog.appendChild(closeBtn);
    dialog.appendChild(zoomBtn);
    dialog.appendChild(stage);
    dialog.appendChild(caption);
    root.appendChild(backdrop);
    root.appendChild(dialog);
    document.body.appendChild(root);

    closeBtn.addEventListener("click", close);
    zoomBtn.addEventListener("click", function () { toggleZoom(); });
    backdrop.addEventListener("click", close);
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) close();
    });
    photo.addEventListener("dblclick", function (event) {
      event.preventDefault();
      toggleZoom(event.clientX, event.clientY);
    });
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove);
    stage.addEventListener("pointerup", onPointerUp);
    stage.addEventListener("pointercancel", onPointerUp);
    stage.addEventListener("wheel", onWheel, { passive: false });
  }

  function setZoomLabel() {
    var zoomed = scale > 1.01;
    zoomBtn.setAttribute("aria-pressed", String(zoomed));
    zoomBtn.setAttribute("aria-label", zoomed ? t("lightbox.zoomOut") : t("lightbox.zoomIn"));
    zoomBtn.textContent = zoomed ? t("lightbox.zoomOut") : t("lightbox.zoomIn");
    root.classList.toggle("is-zoomed", zoomed);
  }

  function applyTransform() {
    photo.style.transform = "translate(" + tx + "px, " + ty + "px) scale(" + scale + ")";
  }

  function resetView() {
    scale = 1;
    tx = 0;
    ty = 0;
    applyTransform();
    setZoomLabel();
  }

  function clampPan() {
    if (scale <= 1) {
      tx = 0;
      ty = 0;
      return;
    }
    var rect = stage.getBoundingClientRect();
    var maxX = Math.max(0, (photo.clientWidth * scale - rect.width) / 2 + 24);
    var maxY = Math.max(0, (photo.clientHeight * scale - rect.height) / 2 + 24);
    tx = Math.min(maxX, Math.max(-maxX, tx));
    ty = Math.min(maxY, Math.max(-maxY, ty));
  }

  function toggleZoom(cx, cy) {
    if (scale > 1.01) {
      resetView();
      return;
    }
    scale = ZOOM_STEP;
    if (typeof cx === "number") {
      var rect = stage.getBoundingClientRect();
      tx = (rect.left + rect.width / 2 - cx) * (scale - 1);
      ty = (rect.top + rect.height / 2 - cy) * (scale - 1);
    }
    clampPan();
    applyTransform();
    setZoomLabel();
  }

  function lockScroll() {
    scrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("lightbox-open");
    document.body.classList.add("lightbox-open");
    document.body.style.top = "-" + scrollY + "px";
  }
  function unlockScroll() {
    document.documentElement.classList.remove("lightbox-open");
    document.body.classList.remove("lightbox-open");
    document.body.style.top = "";
    window.scrollTo(0, scrollY);
  }

  function focusables() {
    return [closeBtn, zoomBtn].filter(function (node) { return node && !node.disabled; });
  }

  function open(img) {
    ensure();
    if (!root.hidden) return;
    opener = img;
    photo.src = srcOf(img);
    photo.alt = img.getAttribute("alt") || "";
    var text = captionOf(img);
    caption.textContent = text;
    caption.hidden = !text;
    dialog.setAttribute("aria-label", t("lightbox.dialog"));
    closeBtn.setAttribute("aria-label", t("close"));
    closeBtn.textContent = t("close");
    resetView();
    root.hidden = false;
    lockScroll();
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(function () {
      root.classList.add("is-open");
      closeBtn.focus();
    });
  }

  function finishClose() {
    root.classList.remove("is-open", "is-dragging");
    root.hidden = true;
    photo.removeAttribute("src");
    photo.style.transform = "";
    dialog.style.transform = "";
    dialog.style.opacity = "";
    unlockScroll();
    document.removeEventListener("keydown", onKey);
    pointers.clear();
    closing = false;
    if (opener && typeof opener.focus === "function") opener.focus();
    opener = null;
  }

  function close() {
    if (!root || root.hidden || closing) return;
    closing = true;
    if (reduceMotion()) {
      finishClose();
      return;
    }
    root.classList.remove("is-open");
    window.setTimeout(finishClose, 180);
  }

  function onKey(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab") return;
    var nodes = focusables();
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function pinchDistance() {
    var pts = Array.from(pointers.values());
    if (pts.length < 2) return 0;
    var dx = pts[0].x - pts[1].x;
    var dy = pts[0].y - pts[1].y;
    return Math.hypot(dx, dy);
  }

  function onPointerDown(event) {
    if (root.hidden) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    dragging = true;
    lastX = startX = event.clientX;
    lastY = startY = event.clientY;
    startTy = ty;
    if (pointers.size === 2) {
      pinchStart = pinchDistance();
      pinchScale = scale;
    }
  }

  function onPointerMove(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinchStart) {
      var next = pinchScale * (pinchDistance() / pinchStart);
      scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
      clampPan();
      applyTransform();
      setZoomLabel();
      return;
    }
    var dx = event.clientX - lastX;
    var dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (scale > 1.01) {
      tx += dx;
      ty += dy;
      clampPan();
      applyTransform();
      return;
    }
    var swipe = event.clientY - startY;
    if (swipe > 0 && Math.abs(swipe) > Math.abs(event.clientX - startX)) {
      root.classList.add("is-dragging");
      dialog.style.transform = "translateY(" + swipe + "px)";
      dialog.style.opacity = String(Math.max(0.35, 1 - swipe / 320));
    }
  }

  function onPointerUp(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    if (pointers.size === 1) {
      var remaining = pointers.values().next().value;
      lastX = startX = remaining.x;
      lastY = startY = remaining.y;
      startTy = ty;
      return;
    }
    if (pointers.size) return;
    dragging = false;
    var dx = event.clientX - startX;
    var dy = event.clientY - startY;
    var moved = Math.hypot(dx, dy);
    if (scale <= 1.01 && dy > SWIPE_CLOSE && Math.abs(dy) > Math.abs(dx)) {
      close();
      return;
    }
    dialog.style.transform = "";
    dialog.style.opacity = "";
    root.classList.remove("is-dragging");
    if (moved < 10) {
      var now = Date.now();
      if (now - lastTap < DOUBLE_MS && Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) < DOUBLE_PX) {
        toggleZoom(event.clientX, event.clientY);
        lastTap = 0;
        return;
      }
      lastTap = now;
      lastTapX = event.clientX;
      lastTapY = event.clientY;
    }
  }

  function onWheel(event) {
    if (root.hidden) return;
    if (!event.ctrlKey && Math.abs(event.deltaY) < 1) return;
    event.preventDefault();
    var next = scale * (event.deltaY < 0 ? 1.12 : 0.9);
    scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    if (scale <= 1.01) resetView();
    else {
      clampPan();
      applyTransform();
      setZoomLabel();
    }
  }

  function onActivate(event) {
    var img = event.target.closest && event.target.closest("img.lightbox-ready");
    if (!img) {
      var frame = event.target.closest && event.target.closest(".lightbox-frame");
      img = frame && frame.querySelector("img.lightbox-ready");
    }
    if (!img || (root && !root.hidden)) return;
    if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open(img);
  }

  document.addEventListener("click", onActivate);
  document.addEventListener("keydown", onActivate);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { scan(); });
  else scan();

  window.BlastoLightbox = { scan: scan, open: open, close: close, strings: STRINGS };
})(window, document);
