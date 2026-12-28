import { formatDate as localizedDate } from "../../i18n/datetime.mjs";
import { actionState } from "../action.js";
import { renderTurnstile, resetTurnstile, turnstileToken, whenTurnstile } from "../turnstile.js";
export const copy = {
  en: {
    hosting: "Where should Blasto run?",
    ownCloud: "My cloud account",
    onPremise: "My computer or server",
    cloud: "Blasto Cloud",
    pilot: "Blasto Cloud is available by invitation during the pilot. Join the waitlist to request access.",
    cloudName: "Workspace address",
    slugHelp: "Enter a name using letters, numbers and hyphens. Blasto provides the rest of the address.",
    people: "Paid users, including you",
    peopleHelp: "Count each person once across apps. Bots and workers are excluded.",
    cadence: "Billing",
    trialChoice: "Free trial without a card",
    monthly: "Pay monthly",
    annual: "Pay annually",
    annualTotal: "Annual total",
    annualSavings: "This total includes {saving} in savings compared with 12 monthly payments.",
    workspacePlan: "Your current plan",
    monthlyPrice: "Monthly subscription",
    annualPrice: "Annual subscription",
    startPaid: "Subscribe to Blasto Cloud",
    upgrade: "Keep your Blasto Cloud workspace",
    ownerHint: "Use the email address that received your trial invitation. Your workspace, users and files stay in place.",
    checkout: "Continue to secure checkout",
    payment: "Review your order before paying. This subscription starts when you pay.",
    renewMonthly: "You pay the total now and every month until you cancel.",
    renewAnnual: "You pay the full year now. The subscription renews annually until you cancel.",
    upgradeCanceled: "Your trial is unchanged. Reopen the private link in your welcome email to subscribe.",
    upgradeClosed: "Subscriptions are temporarily unavailable. Please contact Blasto for help.",
    estimate: "Monthly price after the trial",
    software: "Software subscription",
    base: "Cloud workspace",
    userFee: "{n} × {unit} per user",
    monthlyTotal: "Monthly total",
    noRenewal: "Nothing is due today. Your trial does not renew automatically.",
    ownedHosting: "You run Blasto and pay your own hosting costs. There is no Blasto hosting fee.",
    invalid_workspace: "Choose another workspace name. Use only letters, numbers and hyphens.",
    invalid_quantity: "Enter a whole number of users within the plan limit.",
    cloud_conflict: "This address or quote is no longer available. Check the name and refresh the price.",
    cloud_unavailable: "Blasto Cloud is unavailable right now. Try again later or join the waitlist.",
    cloud_quote_required: "Review the updated total before continuing.",
    updatingPrice: "Checking the current price…",
    refreshPrice: "Refresh price",
    openCore: "Open Blasto Core",
    refreshCloud: "Check setup progress",
    cloudReady: "Your workspace is ready",
    cloudWait: "Blasto will email you when your workspace is ready. You can also check here.",
    cloudQueued: "Setting up your workspace",
    cloudDeployed: "Verifying sign-in",
    cloudPaused: "Workspace access is paused. Contact Blasto for help.",
    cloudMoving: "Workspace maintenance in progress",
    cloudOpen: "Use your workspace address to sign in.",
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
    signup: "Start your {days}-day free trial", trial: "Start your {days}-day free trial", success: "Your Blasto workspace",
    cancel: "Checkout canceled", canceled: "Start a 14-day free trial with your invite. No card is required.",
    switchTrial: "Start a 14-day free trial", free: "Start 14-day free trial",
    choose: "Choose a plan", plan: "Product or bundle",
    core: "Blasto Core", commandCenter: "Blasto Command Center",
    builder: "Builder Bundle", operations: "Operations Bundle",
    products: "Individual products", bundles: "Bundles",
    account: "Account and workspace", name: "Full name", email: "Work email", company: "Company or workspace name",
    next: "Continue", billing: "Manage existing billing", portal: "Manage billing", steps: "Next steps",
    web: "Open Blasto on the web", vibe: "Download the Blasto Vibe app", bots: "Download the Blasto Bots app",
    help: "For setup instructions, open Help & Docs in the app.", noCard: "{days} days free. No card required.",
    trial_already_started: "A trial already exists for this email and plan.",
    rate_limited: "Too many attempts. Try again in 10 minutes.", error: "Unable to continue. Check your details and try again.",
    TURNSTILE_REQUIRED: "Complete the bot check before continuing.", TURNSTILE_FAILED: "The bot check failed. Try again.",
    TURNSTILE_UNAVAILABLE: "Bot protection is unavailable. Try again later.",
    portal_login_required: "Billing login is unavailable. Please contact Blasto Inc.",
    preview: "Preview only. No live access or charges.", active: "Subscription active", trialing: "Trial active",
    pending: "Awaiting confirmation", workspace: "Workspace", license: "License", start: "Started", end: "Period ends",
    mail: "Check your email for access details.", wait: "Refresh to check provisioning or look for an email from Blasto Inc.",
  },
  es: {
    hosting: "¿Dónde desea usar Blasto?",
    ownCloud: "Mi cuenta en la nube",
    onPremise: "Mi equipo o servidor",
    cloud: "Blasto Cloud",
    pilot: "Durante el programa piloto se puede acceder a Blasto Cloud por invitación. Inscríbase en la lista de espera para solicitar acceso.",
    cloudName: "Dirección del espacio de trabajo",
    slugHelp: "Ingrese un nombre con letras, números y guiones. Blasto proporciona el resto de la dirección.",
    people: "Usuarios de pago, incluido usted",
    peopleHelp: "Cuente a cada persona una sola vez entre todas las aplicaciones. Se excluyen los bots y los equipos de trabajo.",
    cadence: "Facturación",
    trialChoice: "Prueba gratuita sin tarjeta",
    monthly: "Pagar cada mes",
    annual: "Pagar cada año",
    annualTotal: "Total anual",
    annualSavings: "Este total incluye un ahorro de {saving} en comparación con 12 pagos mensuales.",
    workspacePlan: "Su plan actual",
    monthlyPrice: "Suscripción mensual",
    annualPrice: "Suscripción anual",
    startPaid: "Suscríbase a Blasto Cloud",
    upgrade: "Conserve su espacio de Blasto Cloud",
    ownerHint: "Utilice la dirección de correo donde recibió la invitación. Conservará su espacio, sus usuarios y sus archivos.",
    checkout: "Continuar al pago seguro",
    payment: "Revise su pedido antes de pagar. La suscripción comienza cuando realiza el pago.",
    renewMonthly: "Pagará el total ahora y cada mes hasta que cancele la suscripción.",
    renewAnnual: "Pagará el año completo ahora. La suscripción se renovará cada año hasta que la cancele.",
    upgradeCanceled: "Su prueba sigue igual. Para suscribirse, vuelva a abrir el enlace privado del correo de bienvenida.",
    upgradeClosed: "Las suscripciones no están disponibles temporalmente. Póngase en contacto con Blasto para obtener ayuda.",
    estimate: "Precio mensual después de la prueba",
    software: "Suscripción al software",
    base: "Espacio en la nube",
    userFee: "{n} × {unit} por usuario",
    monthlyTotal: "Total mensual",
    noRenewal: "Hoy no debe pagar nada. Su prueba no se renueva automáticamente.",
    ownedHosting: "Usted gestiona Blasto y paga sus propios gastos de alojamiento. Blasto no le cobra por alojamiento.",
    invalid_workspace: "Elija otro nombre para el espacio. Use solo letras, números y guiones.",
    invalid_quantity: "Ingrese un número entero de usuarios dentro del límite del plan.",
    cloud_conflict: "Esta dirección o cotización ya no está disponible. Revise el nombre y actualice el precio.",
    cloud_unavailable: "Blasto Cloud no está disponible en este momento. Vuelva a intentarlo más tarde o inscríbase en la lista de espera.",
    cloud_quote_required: "Revise el total actualizado antes de continuar.",
    updatingPrice: "Consultando el precio actual…",
    refreshPrice: "Actualizar precio",
    openCore: "Abrir Blasto Core",
    refreshCloud: "Consultar el progreso de la configuración",
    cloudReady: "Su espacio de trabajo está listo",
    cloudWait: "Blasto le enviará un correo cuando su espacio esté listo. También puede consultar el progreso aquí.",
    cloudQueued: "Estamos configurando su espacio de trabajo",
    cloudDeployed: "Estamos verificando el inicio de sesión",
    cloudPaused: "El acceso al espacio está suspendido. Póngase en contacto con Blasto para obtener ayuda.",
    cloudMoving: "Mantenimiento del espacio en curso",
    cloudOpen: "Utilice la dirección de su espacio para iniciar sesión.",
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
    signup: "Empiece su prueba gratuita de {days} días", trial: "Empiece su prueba gratuita de {days} días", success: "Su espacio de Blasto",
    cancel: "Pago cancelado", canceled: "Empiece una prueba gratuita de 14 días con su invitación. No se requiere tarjeta.",
    switchTrial: "Empezar una prueba gratuita de 14 días", free: "Iniciar prueba gratuita de 14 días",
    choose: "Elija un plan", plan: "Producto o paquete",
    core: "Blasto Core", commandCenter: "Blasto Command Center",
    builder: "Paquete de desarrollo", operations: "Paquete de operaciones",
    products: "Productos individuales", bundles: "Paquetes",
    account: "Cuenta y espacio de trabajo", name: "Nombre completo", email: "Correo de trabajo", company: "Empresa o espacio de trabajo",
    next: "Continuar", billing: "Gestionar la facturación existente", portal: "Gestionar facturación", steps: "Próximos pasos",
    web: "Abrir Blasto en la web", vibe: "Descargar la aplicación Blasto Vibe", bots: "Descargar la aplicación Blasto Bots",
    help: "Para ver los pasos de configuración, abra Ayuda y documentación en la aplicación.", noCard: "{days} días gratis. No se requiere tarjeta.",
    trial_already_started: "Ya existe una prueba para este correo y plan.",
    rate_limited: "Demasiados intentos. Vuelva a intentarlo en 10 minutos.", error: "No se pudo continuar. Revise los datos e inténtelo de nuevo.",
    TURNSTILE_REQUIRED: "Complete la verificación antes de continuar.", TURNSTILE_FAILED: "La verificación falló. Inténtelo de nuevo.",
    TURNSTILE_UNAVAILABLE: "La protección anti-bot no está disponible. Inténtelo de nuevo más tarde.",
    portal_login_required: "No se puede acceder a la facturación. Contacte con Blasto Inc.",
    preview: "Vista previa sin acceso real ni cargos.", active: "Suscripción activa", trialing: "Prueba activa",
    pending: "Pendiente de confirmación", workspace: "Espacio de trabajo", license: "Licencia", start: "Inicio", end: "Fin del período",
    mail: "Consulte su correo para obtener los datos de acceso.", wait: "Actualice la página o busque un correo de Blasto Inc para confirmar el acceso.",
  },
};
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
  // Keep the one-use proof out of cookies, local storage, referrers and Stripe.
  const fragment = new URLSearchParams(location.hash.slice(1));
  const upgrading = (view === "signup" || view === "trial") && fragment.has("upgrade");
  const ticket = upgrading ? fragment.get("upgrade") : "";
  if (upgrading) history.replaceState(null, "", location.pathname + location.search);
  const lang = document.documentElement.lang === "es" ? "es" : "en";
  const base = lang === "es" ? "/es" : "";
  let catalog, receipt, message, notice;
  const text = key => key ? copy[lang][key] || copy[lang].error : "";
  const save = data => sessionStorage.setItem("blasto-signup", JSON.stringify(data));
  const saved = JSON.parse(sessionStorage.getItem("blasto-signup") || "null");
  const days = () => catalog?.trial.default_days || 14;
  // Keep the live regions and the submit controls in sync across plan changes.
  function feedback(button, region, state) {
    actionState(button, state);
    $(region).dataset.state = state;
  }
  let currentQuote, quoteTimer, generation = 0, submitting = false;
  const managed = () => $("hosting").value === "cloud";
  const billing = () => managed() && catalog?.cloud_checkout ? $("cadence").value : "trial";
  const canUpgrade = () => catalog?.cloud_checkout && /^[a-f0-9]{64}$/.test(ticket)
    && $("plan").value === selection && /^[a-z0-9][a-z0-9-]{0,62}$/.test($("slug").value)
    && /^[1-9][0-9]*$/.test($("seats").value);
  const money = cents => new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US",
    { style: "currency", currency: "USD", currencyDisplay: "code" }).format(cents / 100);
  const detail = (list, name, value) => {
    const label = document.createElement("dt"), item = document.createElement("dd");
    label.textContent = name;
    item.textContent = value;
    list.append(label, item);
  };
  function updateSubmit() {
    $("submit").disabled = submitting || !catalog || (managed() && !currentQuote);
  }
  function refreshPrice() {
    const version = ++generation;
    clearTimeout(quoteTimer);
    currentQuote = null;
    const cloud = managed(), closed = cloud && (!catalog?.managed_cloud || (upgrading && !canUpgrade()));
    $("billingChoice").hidden = !catalog?.cloud_checkout;
    $("ownHosting").hidden = cloud;
    $("closed").hidden = !closed;
    $("managed").hidden = $("managed").disabled = !cloud || closed;
    $("savings").hidden = $("quoteDetails").hidden = $("refreshPrice").hidden = true;
    $("quoteDetails").replaceChildren();
    updateSubmit();
    if (!cloud || closed) return;
    const seats = $("seats"), selection = $("plan").value;
    if (!seats.validity.valid) {
      $("quoteStatus").textContent = text("invalid_quantity");
      return;
    }
    $("quoteStatus").textContent = text("updatingPrice");
    const params = new URLSearchParams({ selection, seats: seats.value, interval: billing() });
    quoteTimer = setTimeout(async () => {
      try {
        const { price, savings_cents } = await api("billing/cloud-quote?" + params);
        if (version !== generation) return;
        const list = $("quoteDetails");
        detail(list, text("software"), money(price.software_cents));
        detail(list, text("base"), money(price.base_cents));
        detail(list, text("userFee").replace("{n}", price.seats).replace("{unit}", money(price.user_cents)),
          money(price.hosting_cents - price.base_cents));
        detail(list, text(price.interval === "annual" ? "annualTotal" : "monthlyTotal"), money(price.total_cents));
        if (savings_cents > 0) {
          $("savings").textContent = text("annualSavings").replace("{saving}", money(savings_cents));
          $("savings").hidden = false;
        }
        currentQuote = price;
        list.hidden = false;
        $("quoteStatus").textContent = "";
      } catch (error) {
        if (version !== generation) return;
        $("quoteStatus").textContent = text(error.message);
        $("refreshPrice").hidden = false;
      }
      updateSubmit();
    }, 260);
  }

  function showCloud() {
    $("selfSteps").hidden = $("bots").hidden = $("vibe").hidden = true;
    $("web").hidden = true;
    $("refreshCloud").hidden = false;
    $("details").replaceChildren();
    $("status").textContent = text("pending");
    $("message").textContent = text(message || "cloudWait");
    if (!receipt) return;
    const { host, ready, url, stage, selection } = receipt;
    const status = { deployed: "cloudDeployed", moving: "cloudMoving", active: "cloudPaused" }[stage] || "cloudQueued";
    $("status").textContent = text(ready ? "cloudReady" : status);
    $("message").textContent = text(message || (ready ? "cloudOpen" : stage === "active" ? "" : "cloudWait"));
    detail($("details"), text("cloudName"), host);
    detail($("details"), text("plan"), selection);
    if (ready && /^https:\/\/[a-z0-9-]+\.core\.blasto\.dev$/.test(url) && url === "https://" + host) {
      $("web").href = url;
      $("web").textContent = text("openCore");
      $("web").hidden = false;
      $("refreshCloud").hidden = true;
    }
  }
  function render() {
    $("language").value = lang;
    for (const el of document.querySelectorAll("[data-copy]")) el.textContent = text(el.dataset.copy).replace("{days}", days());
    document.title = document.querySelector("h1").textContent + " · Blasto Inc";
    $("message").textContent = text(message);
    if (view === "success") return showReceipt();
    if (view === "cancel" && query.get("upgrade") === "1") {
      document.querySelector('[data-copy="canceled"]').textContent = text("upgradeCanceled");
      $("switch").hidden = true;
    }
    if (!$("account")) return;
    $("notice").textContent = text(notice);
    if (!catalog) return;
    for (const group of $("plan").children) group.label = text(group.dataset.group);
    for (const option of $("plan").options) {
      if (option.value === "builder" || option.value === "operations") option.text = text(option.value);
    }
    const plan = [...catalog.products, ...catalog.bundles].find(p => p.id === $("plan").value);
    $("included").textContent = includedLabels(plan, catalog, lang);
    const interval = billing(), paid = interval !== "trial", annual = interval === "annual";
    $("terms").textContent = text(paid ? "payment" : "noCard").replace("{days}", days());
    $("submit").textContent = text(paid || upgrading ? "checkout" : "free");
    $("estimate").textContent = text(paid ? (annual ? "annualPrice" : "monthlyPrice") : "estimate");
    $("renewal").textContent = text(paid ? (annual ? "renewAnnual" : "renewMonthly") : "noRenewal");
    if (upgrading) {
      document.querySelector('[data-copy="choose"]').textContent = text("workspacePlan");
      $("slugHelp").hidden = $("peopleHelp").hidden = $("addressPreview").hidden = true;
    }
    if (upgrading && !canUpgrade()) {
      $("closed").querySelector("p").textContent = text("upgradeClosed");
      $("closed").querySelector("a").hidden = $("terms").hidden = true;
    }
    const heading = text(upgrading ? "upgrade" : paid ? "startPaid" : "trial").replace("{days}", days());
    document.querySelector("h1").textContent = heading;
    document.title = heading + " · Blasto Inc";
  }
  function showReceipt() {
    if (receipt?.mode === "cloud" || (!receipt && (query.get("mode") === "cloud" || query.get("hosting") === "cloud"))) return showCloud();
    const info = receipt?.trial || receipt || {};
    const preview = ["mock", "sandbox"].includes(receipt?.mode);
    const status = receipt?.trial || receipt?.trial_days || info.status === "trialing" ? "trialing" : info.status === "active" ? "active" : "pending";
    $("status").textContent = preview ? text("preview") : text(status);
    $("message").textContent = preview ? text("free") : text(info.license_id ? "mail" : "wait");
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
  // Keep the proof in the fragment only on an explicit, same-site language change.
  window.addEventListener("click", event => {
    const link = event.target.closest("footer a[lang]");
    if (!link || event.defaultPrevented || link.origin !== location.origin || !catalog || !$("hosting")) return;
    const target = new URL(link.href);
    target.searchParams.set("hosting", $("hosting").value);
    target.searchParams.set("plan", $("plan").value);
    if (managed()) {
      target.searchParams.set("slug", $("slug").value);
      target.searchParams.set("seats", $("seats").value);
      target.searchParams.set("interval", billing());
    }
    if (upgrading && canUpgrade() && /^\/(es\/)?(signup|trial)\/$/.test(target.pathname)) target.hash = "upgrade=" + ticket;
    link.href = target.href;
  });
  $("language").onchange = () => {
    // Use the same preference and destination as the footer.
    if ($("language").value === lang) return;
    document.querySelector("footer a[lang]").click();
  };
  if (view === "success") {
    const session = query.get("session_id");
    $("refreshCloud").onclick = async () => {
      if (!receipt?.receipt) return location.reload();
      $("refreshCloud").disabled = true;
      try {
        receipt = await api("signup/cloud-status", { id: receipt.id, receipt: receipt.receipt });
        save(receipt);
        message = "";
      } catch (error) {
        message = error.message;
      } finally {
        $("refreshCloud").disabled = false;
        render();
      }
    };
    if (session && query.get("mode") === "stripe") {
      api("signup/status?session_id=" + encodeURIComponent(session)).then(data => {
        receipt = data;
        sessionStorage.removeItem("blasto-signup");
        render();
      }).catch(render);
    } else if (saved && (saved.trial?.id === query.get("trial_id") || saved.session_id === session)) receipt = saved;
  } else if (view === "cancel") {
    const params = new URLSearchParams({ plan: selection });
    if (query.get("hosting") === "cloud") params.set("hosting", "cloud");
    $("switch").href = base + "/trial/?" + params;
  } else {
    if (query.get("portal") === "mock") notice = "preview";
    const choice = query.get("hosting");
    if (["cloud", "cloudflare", "on-premise"].includes(choice)) $("hosting").value = choice;
    $("cadence").onchange = $("plan").onchange = $("hosting").onchange = () => { message = ""; render(); refreshPrice(); };
    $("slug").oninput = () => {
      const preview = $("addressPreview");
      preview.hidden = !$("slug").validity.valid;
      preview.textContent = preview.hidden ? "" : $("slug").value.toLowerCase() + $("suffix").textContent;
    };
    if (upgrading) {
      $("hosting").value = "cloud";
      $("hosting").disabled = $("plan").disabled = $("invite").disabled = $("invitation").hidden = true;
      $("slug").readOnly = $("seats").readOnly = $("cadence").options[0].disabled = true;
      $("ownerHint").hidden = false;
    }
    if (managed()) {
      $("slug").value = query.get("slug") || "";
      $("slug").oninput();
      $("seats").value = query.get("seats") || (upgrading ? "" : "1");
    }
    $("seats").oninput = refreshPrice;
    $("refreshPrice").onclick = refreshPrice;
    $("account").onsubmit = async event => {
      event.preventDefault();
      if (!catalog || $("submit").disabled) return;
      submitting = true;
      feedback($("submit"), "message", "busy");
      message = "working";
      render();
      try {
        const body = { ...Object.fromEntries(new FormData($("account"))), locale: lang,
          "cf-turnstile-response": challenge($("account")) };
        if (upgrading) {
          if (!canUpgrade() || billing() === "trial") throw new Error("upgradeClosed");
          Object.assign(body, { selection, hosting: "cloud", upgrade_token: ticket });
        }
        if (managed()) {
          if (!currentQuote || currentQuote.interval !== billing() ||
              currentQuote.selection !== body.selection || currentQuote.seats !== Number(body.seats))
            throw new Error("cloud_quote_required");
          body.seats = currentQuote.seats;
          body.total_cents = currentQuote.total_cents;
        }
        if (billing() !== "trial") {
          body.interval = billing();
          const order = await api(upgrading ? "billing/cloud-upgrade" : "signup/checkout", body);
          const target = new URL(order.checkout_url);
          if (order.mode !== "stripe" || target.origin !== "https://checkout.stripe.com" ||
              target.username || target.password || order.amount_cents !== body.total_cents) throw new Error("error");
          return location.assign(target.href);
        }
        const result = await api("signup/trial", body);
        save({ ...result, company: body.company });
        location.assign(base + "/signup/success/?trial_id=" + encodeURIComponent(result.trial.id) +
          (result.mode === "cloud" ? "&mode=cloud" : ""));
      } catch (error) {
        submitting = false;
        feedback($("submit"), "message", "error");
        if (managed()) refreshPrice();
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
      for (const key of ["products", "bundles"]) {
        const group = document.createElement("optgroup");
        group.dataset.group = key;
        for (const plan of data[key]) group.append(new Option(plan.name, plan.id, false, plan.id === selection));
        $("plan").append(group);
      }
      if (catalog.cloud_checkout && managed()) {
        const interval = query.get("interval");
        $("cadence").value = ["monthly", "annual"].includes(interval) ? interval : upgrading ? "monthly" : "trial";
      }
      refreshPrice();
      render();
    }).catch(() => { message = "error"; render(); });
  }
  whenTurnstile(renderTurnstile);
  render();
}
if (typeof document !== "undefined") init();
