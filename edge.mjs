import { decide, facts, route, services, shapes } from "./blasto/blasto-runtime.mjs";
import en from "./i18n/locales/en.json" with { type: "json" };
import es from "./i18n/locales/es.json" with { type: "json" };
import { requestLanguage } from "./i18n/languages.mjs";
import { localizedAsset } from "./i18n/site.mjs";
import { handleBillingApi } from "./billing-api.mjs";
import { handle } from "./generated/greeting/worker.mjs";
import { turnstileToken, verifyTurnstile } from "./turnstile.mjs";

// This file connects requests, bindings and fetch. blasto/edge.blasto decides routes,
// headers, waitlist validation and every reply.
export default {
  async fetch(request, env) {
    const action = route(request);
    if (["waitlist", "waitlistMethod", "preflight"].includes(action)) return waitlist(request, env, action);
    if (action === "asset") return localizedAsset(request, env.ASSETS, env);
    if (["greeting", "greetingMethod", "invalidGreeting"].includes(action)) return greeting(request, action);
    return handleBillingApi(request, env, undefined, action);
  },
};

async function greeting(request, action) {
  // Call the compiled handler in this Worker. Only the server's UTC hour
  // crosses into WebAssembly. There is no network call to this URL.
  const now = new Date();
  const result = action === "greeting" && handle(new Request(`https://blasto.dev/api/greeting?hour=${now.getUTCHours()}`));
  const text = result.ok ? (await result.json()).greeting : "";
  const colo = request.cf?.colo;
  const { status, headers, body } = decide("greeting", { action, greeting: text, now: now.getTime(),
    colo: typeof colo === "string" ? colo : "" });
  return Response.json(body, { status, headers });
}

async function waitlist(request, env, action) {
  const { preflight, headers } = decide("corsHeaders", { caller: request.headers.get("Origin") || "", allowed: env.ALLOWED_ORIGINS || "" });
  if (action === "preflight") return new Response(null, { status: preflight, headers });

  function fail(error, locale) {
    const { status, key, body, headers: extra } = decide("waitFailure", { error, locale });
    const message = (locale === "es" ? es : en)[key];
    return Response.json({ ...body, message }, { status, headers: { ...headers, ...extra } });
  }
  const { lang } = requestLanguage(request);
  const input = action === "waitlist" ? await request.json().catch(() => null) : null;
  const { error, locale, challenge: expected, body } = decide("waitlist", { action, body: facts(input, shapes.waitlist),
    media: request.headers.get("Content-Type") || "", locale: lang });
  if (error) return fail(error, locale);

  const challenge = await verifyTurnstile(turnstileToken(input), env, request.headers.get("CF-Connecting-IP"), expected);
  if (!challenge.ok) return fail(challenge.error, locale);

  try {
    const response = await fetch(services(env).waitlist, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const result = await response.json();
    if (decide("admin", { status: response.status, result: facts(result, shapes.admin) })) {
      return Response.json(result, { status: response.status, headers });
    }
  } catch {
    // A lost response may still have triggered an alert. Never retry automatically.
  }
  return fail("", locale);
}
