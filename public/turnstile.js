export function turnstileToken(root = document) {
  return root.querySelector("[name='cf-turnstile-response']")?.value || "";
}

export function resetTurnstile(root = document) {
  const widget = root.querySelector?.(".cf-turnstile") || document.querySelector(".cf-turnstile");
  if (window.turnstile && widget?.dataset.widgetId) window.turnstile.reset(widget.dataset.widgetId);
}

export function renderTurnstile() {
  if (!window.turnstile) return;
  for (const widget of document.querySelectorAll(".cf-turnstile")) {
    const sitekey = widget.dataset.sitekey;
    if (!sitekey || widget.dataset.widgetId) continue;
    widget.dataset.widgetId = window.turnstile.render(widget, {
      sitekey,
      action: widget.dataset.action,
      size: widget.clientWidth < 300 ? "compact" : "flexible",
    });
  }
}

export function whenTurnstile(run) {
  if (window.turnstile) return run();
  window.blastoTurnstileReady = run;
}
