import { decide, invoke, route, headers as apiHeaders, address } from "./blasto/blasto-runtime.mjs";
import en from "./i18n/locales/en.json" with { type: "json" };
import es from "./i18n/locales/es.json" with { type: "json" };
import { normalizeLanguage, requestLanguage } from "./i18n/languages.mjs";
import { localizedAsset } from "./i18n/site.mjs";
import { handleBillingApi } from "./billing-api.mjs";
import { handle } from "./generated/greeting/worker.mjs";
import { turnstileToken, verifyTurnstile } from "./turnstile.mjs";

function json(status, body) {
  const headers = { ...apiHeaders };
  if (status === 405) headers.Allow = "GET";
  return Response.json(body, { status, headers });
}

export default {
  async fetch(request, env) {
    const action = route(request);
    if (["waitlist", "waitlistMethod", "preflight"].includes(action)) return waitlist(request, env, action);
    if (action === "asset") return localizedAsset(request, env.ASSETS, env);
    if (action === "greetingMethod") return json(405, { error: "method_not_allowed" });
    if (action === "invalidGreeting") return json(400, { error: "invalid_request" });
    if (action !== "greeting") return handleBillingApi(request, env, undefined, action);

    // Call the compiled handler in this Worker. Only the server's UTC hour
    // crosses into WebAssembly. There is no network call to this URL.
    const now = new Date();
    const result = handle(new Request(`https://blasto.dev/api/greeting?hour=${now.getUTCHours()}`));
    if (!result.ok) return json(500, { error: "calculation_failed" });
    const { greeting } = await result.json();
    const code = request.cf?.colo;
    const colo = typeof code === "string" && /^[A-Z]{3}$/.test(code) ? code : null;
    return json(200, { greeting, utc: now.toISOString(), colo });
  },
};

async function waitlist(request, env, action) {
  const headers = { ...apiHeaders, ...JSON.parse(invoke("corsHeaders")) };
  const caller = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(value => value.trim());
  if (decide("cors", { caller, allowed })) headers["Access-Control-Allow-Origin"] = caller;
  if (action === "preflight") return new Response(null, { status: 204, headers });

  let locale = requestLanguage(request).lang;
  function fail(error) {
    const { status, key } = JSON.parse(invoke("waitFailure", error));
    const message = (locale === "es" ? es : en)["waitlist." + key];
    return Response.json({ ...JSON.parse(invoke("waitError", error)), message, locale }, { status, headers });
  }
  if (action === "waitlistMethod") {
    headers.Allow = "POST, OPTIONS";
    return fail("METHOD_NOT_ALLOWED");
  }
  const invalid = () => fail("INVALID_INPUT");
  if (invoke("contentType", request.headers.get("Content-Type") || "") !== "true") return invalid();
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input)) return invalid();
  locale = normalizeLanguage(input.language) || locale;
  const body = { language: locale, source: "website" };
  let fields = true;
  for (const field of ["name", "email", "company", "use_case"]) {
    if (input[field] === undefined) continue;
    if (typeof input[field] !== "string") { fields = false; break; }
    const value = input[field].trim();
    if (value) body[field] = value;
  }
  if (!decide("waitlist", { fields, name: Boolean(body.name), address: address(body.email) })) return invalid();
  body.email = body.email.toLowerCase();

  const challenge = await verifyTurnstile(turnstileToken(input), env, request.headers.get("CF-Connecting-IP"), "waitlist");
  if (!challenge.ok) return fail(challenge.error);

  const origin = env.ADMIN_API_URL || env.BLASTO_ADMIN_URL || "https://admin.blasto.dev";
  try {
    const response = await fetch(origin.replace(/\/+$/, "") + "/api/v1/waitlist", {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const isRedirect = (response.status >= 300 && response.status < 400) || response.type === "opaqueredirect";
    const result = isRedirect ? null : await response.json();
    if (decide("admin", {
      version: result?.api_version === "1" ? "1" : "", status: response.status,
      success: result?.ok === true, pending: result?.data?.request?.status === "pending",
      id: result?.data?.request?.id != null,
      failure: result?.ok === false && typeof result.error === "string" && typeof result.message === "string",
      locale: typeof result?.locale === "string" ? result.locale : "",
    })) return Response.json(result, { status: response.status, headers });
  } catch {
    // A lost response may still have triggered an alert. Never retry automatically.
  }
  return fail("WAITLIST_UNAVAILABLE");
}
