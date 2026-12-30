import { decide, route } from "./blasto/blasto-runtime.mjs";
import en from "./i18n/locales/en.json" with { type: "json" };
import es from "./i18n/locales/es.json" with { type: "json" };
import { requestLanguage } from "./i18n/languages.mjs";
import { localizedAsset } from "./i18n/site.mjs";
import { handle } from "./generated/greeting/worker.mjs";

// This file connects requests, assets and the clock. blasto/edge.blasto decides routes,
// headers and every reply. Nothing here logs, stores or forwards a request.
export default {
  async fetch(request, env) {
    const action = route(request);
    if (action === "asset") return localizedAsset(request, env.ASSETS);
    if (["waitlistClosed", "billingClosed"].includes(action)) return closed(request, action);
    return greeting(request, action);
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

function closed(request, action) {
  const { status, headers, key, body } = decide("closed", { action, locale: requestLanguage(request).lang });
  return Response.json({ ...body, message: (body.locale === "es" ? es : en)[key] }, { status, headers });
}
