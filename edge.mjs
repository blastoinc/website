import en from "./i18n/locales/en.json" with { type: "json" };
import es from "./i18n/locales/es.json" with { type: "json" };
import { normalizeLanguage, requestLanguage } from "./i18n/languages.mjs";
import { localizedAsset } from "./i18n/site.mjs";
import { handleBillingApi } from "./billing-api.mjs";
import { handle } from "./generated/greeting/worker.mjs";
import { turnstileToken, verifyTurnstile } from "./turnstile.mjs";

function json(status, body) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (status === 405) headers.Allow = "GET";
  return Response.json(body, { status, headers });
}

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    if (pathname === "/api/v1/waitlist" || pathname === "/api/waitlist") return waitlist(request, env);
    if (pathname.startsWith("/api/billing/") || pathname.startsWith("/api/signup/") || pathname === "/api/webhooks/stripe") {
      return handleBillingApi(request, env);
    }
    if (pathname !== "/api/greeting") return localizedAsset(request, env.ASSETS, env);
    if (request.method !== "GET") return json(405, { error: "method_not_allowed" });
    if (search || request.body) return json(400, { error: "invalid_request" });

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

async function waitlist(request, env) {
  const headers = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const caller = request.headers.get("Origin");
  const allowed = ["https://blasto.dev", "https://www.blasto.dev",
    ...(env.ALLOWED_ORIGINS || "").split(",").map(value => value.trim())];
  if (caller && caller !== "*" && allowed.includes(caller)) headers["Access-Control-Allow-Origin"] = caller;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

  let locale = requestLanguage(request).lang;
  function fail(status, error, key) {
    const message = (locale === "es" ? es : en)["waitlist." + key];
    return Response.json({ ok: false, api_version: "1", error, message, locale }, { status, headers });
  }
  if (request.method !== "POST") {
    headers.Allow = "POST, OPTIONS";
    return fail(405, "METHOD_NOT_ALLOWED", "method");
  }
  const invalid = () => fail(400, "INVALID_INPUT", "invalid");
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) return invalid();
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input)) return invalid();
  locale = normalizeLanguage(input.language) || locale;
  const body = { language: locale, source: "website" };
  for (const field of ["name", "email", "company", "use_case"]) {
    if (input[field] === undefined) continue;
    if (typeof input[field] !== "string") return invalid();
    const value = input[field].trim();
    if (value) body[field] = value;
  }
  if (!body.name || !body.email || body.email.length > 254 ||
      !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(body.email)) return invalid();
  body.email = body.email.toLowerCase();

  const challenge = await verifyTurnstile(turnstileToken(input), env, request.headers.get("CF-Connecting-IP"), "waitlist");
  if (!challenge.ok) {
    const key = challenge.error === "TURNSTILE_UNAVAILABLE" ? "unavailable" : "challenge";
    return fail(challenge.status, challenge.error, key);
  }

  const origin = env.ADMIN_API_URL || env.BLASTO_ADMIN_URL || "https://admin.blasto.dev";
  try {
    const response = await fetch(origin.replace(/\/+$/, "") + "/api/v1/waitlist", {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const isRedirect = (response.status >= 300 && response.status < 400) || response.type === "opaqueredirect";
    const result = isRedirect ? null : await response.json();
    if (result?.api_version === "1") {
      if (response.status === 200 && result.ok === true && result.data?.request?.status === "pending" &&
          result.data.request.id != null) return Response.json(result, { headers });
      if (!response.ok && result.ok === false && typeof result.error === "string" &&
          typeof result.message === "string" && ["en", "es"].includes(result.locale)) {
        return Response.json(result, { status: response.status, headers });
      }
    }
  } catch {
    // A lost response may still have triggered an alert. Never retry automatically.
  }
  return fail(502, "WAITLIST_UNAVAILABLE", "error");
}
