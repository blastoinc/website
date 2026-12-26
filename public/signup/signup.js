import { formatDate as localizedDate } from "../../i18n/datetime.mjs";
import { actionState } from "../action.js";
import { renderTurnstile, resetTurnstile, turnstileToken, whenTurnstile } from "../turnstile.js";
export const copy = {
  en: {
    working: "Working…",
    invite: "Invite code",
    needInvite: "Need an invite? Join the waitlist",
    INVITE_REQUIRED: "Enter your invite code.",
    INVITE_INVALID: "Check your invite code and try again.",
    INVITE_REVOKED: "This invite has been revoked.",
    INVITE_EXPIRED: "This invite has expired.",
    INVITE_EXHAUSTED: "This invite has no uses left.",
    INVITE_SERVICE_UNAVAILABLE: "We cannot verify your invite right now. Try again later.",
    RATE_LIMITED: "Too many invite attempts. Try again later.",
    signup: "Set up your subscription", trial: "Start your {days}-day free trial", success: "Your Blasto workspace",
    cancel: "Checkout canceled", canceled: "You can retry checkout or try Blasto without a card.",
    retry: "Retry Stripe Checkout", switchTrial: "Start a 14-day free trial", free: "Start Free Trial",
    paid: "Subscribe via Stripe", choose: "Choose a plan", plan: "Product or bundle",
    core: "Blasto Core", commandCenter: "Blasto Command Center",
    builder: "Builder Bundle", operations: "Operations Bundle",
    products: "Individual products", bundles: "Bundles", monthly: "Monthly", annual: "Annual",
    unpublished: "Pricing is coming soon.",
    startFree: "Start Blasto Free", freeTerms: "Permanent Free workspace. No card required.",
    freeActive: "Free workspace active",
    promo: "Promo code", apply: "Apply", applied: "{pct}% off the subscription", card: "Add a card now and subscribe after the trial",
    account: "Account and workspace", name: "Full name", email: "Work email", company: "Company or workspace name",
    next: "Continue", billing: "Manage existing billing", portal: "Manage billing", steps: "Next steps",
    web: "Open Blasto on the web", vibe: "Download the Blasto Vibe app", bots: "Download the Blasto Bots app",
    help: "For setup instructions, open Help & Docs in the app.", month: "month", year: "year", noCard: "{days} days free. No card required. Pay only if you subscribe.",
    withCard: "Free for {days} days, then billed automatically.", now: "Billing begins at checkout.",
    invalid_promo: "Check the promo code and try again.", trial_already_started: "A trial already exists for this email and plan.",
    rate_limited: "Too many attempts. Try again in 10 minutes.", error: "Unable to continue. Check your details and try again.",
    TURNSTILE_REQUIRED: "Complete the bot check before continuing.", TURNSTILE_FAILED: "The bot check failed. Try again.",
    TURNSTILE_UNAVAILABLE: "Bot protection is unavailable. Try again later.",
    portal_login_required: "Billing login is unavailable. Please contact Blasto Inc.",
    preview: "Preview only. No live access or charges.", active: "Subscription active", trialing: "Trial active",
    pending: "Awaiting confirmation", workspace: "Workspace", license: "License", start: "Started", end: "Period ends",
    mail: "Check your email for access details.", wait: "Refresh to check provisioning or look for an email from Blasto Inc.",
  },
  es: {
    working: "Procesando…",
    invite: "Código de invitación",
    needInvite: "¿Necesita una invitación? Únase a la lista de espera",
    INVITE_REQUIRED: "Ingrese su código de invitación.",
    INVITE_INVALID: "Revise su código de invitación e inténtelo de nuevo.",
    INVITE_REVOKED: "Se ha revocado esta invitación.",
    INVITE_EXPIRED: "Esta invitación ha caducado.",
    INVITE_EXHAUSTED: "Esta invitación ha alcanzado el límite de usos.",
    INVITE_SERVICE_UNAVAILABLE: "No podemos verificar su invitación en este momento. Vuelva a intentarlo más tarde.",
    RATE_LIMITED: "Demasiados intentos de verificar la invitación. Vuelva a intentarlo más tarde.",
    signup: "Configure su suscripción", trial: "Empiece su prueba gratuita de {days} días", success: "Su espacio de Blasto",
    cancel: "Pago cancelado", canceled: "Puede volver a intentar el pago o probar Blasto sin tarjeta.",
    retry: "Reintentar el pago con Stripe", switchTrial: "Empezar una prueba gratuita de 14 días", free: "Iniciar prueba gratuita",
    paid: "Suscribirse con Stripe", choose: "Elija un plan", plan: "Producto o paquete",
    core: "Blasto Core", commandCenter: "Blasto Command Center",
    builder: "Paquete de desarrollo", operations: "Paquete de operaciones",
    products: "Productos individuales", bundles: "Paquetes", monthly: "Mensual", annual: "Anual",
    unpublished: "Los precios llegarán pronto.",
    startFree: "Empiece Blasto Free", freeTerms: "Espacio Free permanente. No se requiere tarjeta.",
    freeActive: "Espacio Free activo",
    promo: "Código promocional", apply: "Aplicar", applied: "{pct} % de descuento en la suscripción", card: "Añadir una tarjeta ahora y suscribirme después de la prueba",
    account: "Cuenta y espacio de trabajo", name: "Nombre completo", email: "Correo de trabajo", company: "Empresa o espacio de trabajo",
    next: "Continuar", billing: "Gestionar la facturación existente", portal: "Gestionar facturación", steps: "Próximos pasos",
    web: "Abrir Blasto en la web", vibe: "Descargar la aplicación Blasto Vibe", bots: "Descargar la aplicación Blasto Bots",
    help: "Para ver los pasos de configuración, abra Ayuda y documentación en la aplicación.", month: "mes", year: "año", noCard: "{days} días gratis sin tarjeta. Solo paga si se suscribe.",
    withCard: "{days} días gratis y después cobro automático.", now: "La facturación comienza al pagar.",
    invalid_promo: "Compruebe el código promocional e inténtelo de nuevo.", trial_already_started: "Ya existe una prueba para este correo y plan.",
    rate_limited: "Demasiados intentos. Vuelva a intentarlo en 10 minutos.", error: "No se pudo continuar. Revise los datos e inténtelo de nuevo.",
    TURNSTILE_REQUIRED: "Complete la verificación antes de continuar.", TURNSTILE_FAILED: "La verificación falló. Inténtelo de nuevo.",
    TURNSTILE_UNAVAILABLE: "La protección anti-bot no está disponible. Inténtelo de nuevo más tarde.",
    portal_login_required: "No se puede acceder a la facturación. Contacte con Blasto Inc.",
    preview: "Vista previa sin acceso real ni cargos.", active: "Suscripción activa", trialing: "Prueba activa",
    pending: "Pendiente de confirmación", workspace: "Espacio de trabajo", license: "Licencia", start: "Inicio", end: "Fin del período",
    mail: "Consulte su correo para obtener los datos de acceso.", wait: "Actualice la página o busque un correo de Blasto Inc para confirmar el acceso.",
  },
};
const region = lang => lang === "es" ? "es-ES" : "en-US";
export function includedLabels(plan, catalog, lang) {
  return (plan.products || []).map(id => {
    if (id === "core") return copy[lang].core;
    if (id === "command-center") return copy[lang].commandCenter;
    return catalog.products.find(product => product.id === id)?.name || id;
  }).join(" + ");
}

export function formatDate(value, lang) {
  return localizedDate(value, lang, { dateStyle: "long", timeStyle: "short" });
}
async function api(path, body) {
  const response = await fetch("/api/" + path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : {});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.code);
  return data;
}
function challenge(root) {
  const token = turnstileToken(root);
  if (!token) throw new Error("TURNSTILE_REQUIRED");
  return token;
}
function init() {
  const $ = id => document.getElementById(id);
  const view = document.querySelector(".signup").dataset.view;
  const query = new URLSearchParams(location.search);
  const selection = query.get("plan") || "pulse";
  const lang = document.documentElement.lang === "es" ? "es" : "en";
  const base = lang === "es" ? "/es" : "";
  let catalog, deal, receipt, message, notice, discount;
  let free = view === "trial", interval = "monthly";
  const text = key => key ? copy[lang][key] || copy[lang].error : "";
  const save = data => sessionStorage.setItem("blasto-signup", JSON.stringify(data));
  const saved = JSON.parse(sessionStorage.getItem("blasto-signup") || "null");
  const days = () => catalog?.trial.default_days || 14;
  // Keep the live regions and the submit controls in sync across plan changes.
  function feedback(button, region, state) {
    actionState(button, state);
    $(region).dataset.state = state;
  }
  function render() {
    $("language").value = lang;
    for (const el of document.querySelectorAll("[data-copy]")) el.textContent = text(el.dataset.copy).replace("{days}", days());
    document.title = document.querySelector("h1").textContent + " · Blasto Inc";
    $("message").textContent = text(message);
    if (view === "success") return showReceipt();
    if (!$("account")) return;
    $("notice").textContent = text(notice);
    $("discount").textContent = deal ? text("applied").replace("{pct}", deal.discount_pct) : text(discount);
    if (!catalog) return;
    for (const group of $("plan").children) group.label = text(group.dataset.group);
    for (const option of $("plan").options) {
      if (option.value === "builder" || option.value === "operations") option.text = text(option.value);
    }
    const plan = [catalog.free, ...catalog.products, ...catalog.bundles].find(p => p.id === $("plan").value);
    const permanent = plan?.id === "free";
    $("price").textContent = text("unpublished");
    $("included").textContent = includedLabels(plan, catalog, lang);
    $("annual").textContent = text("annual");
    $("modes").hidden = permanent;
    $("monthly").hidden = permanent;
    $("annual").hidden = permanent;
    for (const id of ["free", "paid", "annual", "monthly"]) $(id).setAttribute("aria-pressed", String(id === interval || id === (free ? "free" : "paid")));
    $("upfront").hidden = permanent || !free || !catalog.trial.card_upfront_supported;
    $("terms").textContent = permanent ? text("freeTerms") : text(free ? $("card").checked ? "withCard" : "noCard" : "now").replace("{days}", days());
    $("submit").textContent = permanent ? text("startFree") : text(free && !$("card").checked ? "free" : "paid");
    const heading = permanent ? text("startFree") : text(free ? "trial" : "signup").replace("{days}", days());
    document.querySelector("h1").textContent = heading;
    document.title = heading + " · Blasto Inc";
  }
  function showReceipt() {
    const info = receipt?.trial || receipt || {};
    const preview = ["mock", "sandbox"].includes(receipt?.mode);
    const permanent = info.plan === "free" || info.status === "free" || info.selection === "free";
    const status = permanent ? "freeActive" : receipt?.trial || receipt?.trial_days || info.status === "trialing" ? "trialing" : info.status === "active" ? "active" : "pending";
    $("status").textContent = preview && !permanent ? text("preview") : text(status);
    $("message").textContent = preview ? text(permanent ? "startFree" : receipt.trial || receipt.trial_days ? "free" : "paid") : text(info.license_id ? "mail" : "wait");
    $("details").replaceChildren();
    for (const [key, value] of [["plan", info.selection], ["company", receipt?.company], ["workspace", info.tenant_id],
      ["license", info.license_id], ["start", info.started_at], ["end", info.expires_at]]) {
      if (!value) continue;
      const label = document.createElement("dt"), item = document.createElement("dd");
      label.textContent = text(key);
      item.textContent = ["start", "end"].includes(key) ? formatDate(value, lang) : value;
      $("details").append(label, item);
    }
    for (const id of ["web", "vibe", "bots"]) {
      const link = id === "web" ? receipt?.onboarding?.web_url : receipt?.onboarding?.mobile_apps?.[id];
      // Keep the product links for previews and older receipts with relative setup URLs.
      if (link?.startsWith("https://")) {
        $(id).href = link;
        $(id).textContent = text(id);
      }
    }
  }
  $("language").onchange = () => {
    // Use the same preference and destination as the footer.
    if ($("language").value !== lang) document.querySelector("footer a[lang]").click();
  };
  async function checkout(body) {
    const result = await api("signup/checkout", body);
    const savedCheckout = { ...result, company: body.company, selection: body.selection };
    if (result.mode === "stripe") savedCheckout.body = body;
    else {
      savedCheckout.started_at = Date.now();
      if (result.trial_days) savedCheckout.expires_at = savedCheckout.started_at + result.trial_days * 86400000;
    }
    save(savedCheckout);
    location.assign(result.checkout_url);
  }
  if (view === "success") {
    const session = query.get("session_id");
    if (session && query.get("mode") === "stripe") {
      api("signup/status?session_id=" + encodeURIComponent(session)).then(data => {
        receipt = data;
        sessionStorage.removeItem("blasto-signup");
        render();
      }).catch(render);
    } else if (saved && (saved.trial?.id === query.get("trial_id") || saved.session_id === session)) receipt = saved;
  } else if (view === "cancel") {
    const suffix = "?plan=" + encodeURIComponent(selection);
    $("switch").href = base + "/trial/" + suffix;
    $("retry").onclick = async () => {
      if ($("retry").disabled) return;
      if (saved?.body?.selection !== selection) return location.assign(base + "/signup/" + suffix);
      feedback($("retry"), "message", "busy");
      message = "working";
      render();
      try { await checkout({ ...saved.body, locale: lang, "cf-turnstile-response": challenge(document) }); }
      catch (error) { message = error.message; feedback($("retry"), "message", "error"); resetTurnstile(document); render(); }
    };
  } else {
    if (query.get("portal") === "mock") notice = "preview";
    $("upfront").hidden = true;
    $("free").onclick = () => { free = true; render(); };
    $("paid").onclick = () => { free = false; render(); };
    for (const id of ["monthly", "annual"]) $(id).onclick = () => { interval = id; render(); };
    $("card").onchange = $("plan").onchange = render;
    $("promo").oninput = () => {
      deal = discount = null;
      if (!$("apply").disabled) feedback($("apply"), "discount", "");
      render();
    };
    async function apply() {
      const code = $("promo").value.trim();
      if ($("apply").disabled) return;
      if (!code) return $("promo").focus();
      feedback($("apply"), "discount", "busy");
      deal = null;
      discount = "working";
      render();
      try {
        const result = await api("billing/plans?promo=" + encodeURIComponent(code));
        if ($("promo").value.trim() === code) {
          deal = result.promo;
          discount = deal ? null : "invalid_promo";
        }
      } catch (error) {
        if ($("promo").value.trim() === code) discount = error.message;
      }
      feedback($("apply"), "discount", deal ? "success" : discount ? "error" : "");
      render();
    }
    $("apply").onclick = apply;
    $("account").onsubmit = async event => {
      event.preventDefault();
      if (!catalog || $("submit").disabled || $("apply").disabled) return;
      if ($("promo").value.trim() && !deal) return apply();
      feedback($("submit"), "message", "busy");
      message = "working";
      render();
      try {
        const body = { ...Object.fromEntries(new FormData($("account"))), promo_code: deal?.code || "", locale: lang,
          "cf-turnstile-response": challenge($("account")) };
        if (body.selection !== "free" && (!free || $("card").checked)) await checkout({ ...body, interval, include_trial: free });
        else {
          const result = await api("signup/trial", body);
          save({ ...result, company: body.company });
          location.assign(base + "/signup/success/?trial_id=" + encodeURIComponent(result.trial.id));
        }
      } catch (error) {
        feedback($("submit"), "message", "error");
        message = error.message;
        resetTurnstile($("account"));
        render();
      }
    };
    $("billing").onsubmit = async event => {
      event.preventDefault();
      const portal = $("billing").querySelector("button");
      if (portal.disabled) return;
      feedback(portal, "notice", "busy");
      notice = "working";
      render();
      try {
        const result = await api("billing/portal", { email: $("customer").value, return_url: base + "/signup/",
          "cf-turnstile-response": challenge($("billing")) });
        if (result.mode !== "mock") return location.assign(result.portal_url);
        feedback(portal, "notice", "success");
        notice = "preview";
      } catch (error) {
        feedback(portal, "notice", "error");
        notice = error.message;
      }
      resetTurnstile($("billing"));
      render();
    };
    api("billing/plans").then(data => {
      catalog = data;
      if (data.free) $("plan").append(new Option(data.free.name, data.free.id, false, data.free.id === selection));
      for (const key of ["products", "bundles"]) {
        const group = document.createElement("optgroup");
        group.dataset.group = key;
        for (const plan of data[key]) group.append(new Option(plan.name, plan.id, false, plan.id === selection));
        $("plan").append(group);
      }
      $("submit").disabled = false;
      render();
    }).catch(() => { message = "error"; render(); });
  }
  whenTurnstile(renderTurnstile);
  render();
}
if (typeof document !== "undefined") init();
