import { decide } from "./blasto/blasto-runtime.mjs";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";


function hosts(env) {
  const allowed = new Set();
  if (env.BLASTO_SITE_URL) {
    try { allowed.add(new URL(env.BLASTO_SITE_URL).hostname); } catch { /* Ignore a malformed site URL. */ }
  }
  for (const host of (env.TURNSTILE_HOSTNAMES || "").split(",")) {
    const value = host.trim().toLowerCase();
    if (value) allowed.add(value);
  }
  return allowed;
}

function actions(expectedAction) {
  return new Set((Array.isArray(expectedAction) ? expectedAction : [expectedAction]).filter(Boolean));
}

export function turnstileToken(body) {
  if (!body || typeof body !== "object") return "";
  const token = body["cf-turnstile-response"] ?? body.turnstile;
  return typeof token === "string" ? token : "";
}

export function injectTurnstileSiteKey(html, siteKey) {
  const key = typeof siteKey === "string" ? siteKey.trim() : "";
  if (!key || !html.includes('class="cf-turnstile"')) return html;
  const escaped = key.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  return html.replaceAll('class="cf-turnstile" data-sitekey=""', 'class="cf-turnstile" data-sitekey="' + escaped + '"');
}

export async function verifyTurnstile(token, env, ip, expectedAction) {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim();
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  const expected = [...actions(expectedAction)].filter(value => typeof value === "string");
  const check = decide("challenge", { configured: Boolean(siteKey && secret),
    size: typeof token === "string" ? token.length : 0, actions: expected });
  if (!check.ok) return check;

  let result;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const response = await fetch(SITEVERIFY, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("siteverify " + response.status);
    result = await response.json();
  } catch {
    result = null;
  }
  return decide("verification", {
    success: result?.success === true, actions: expected,
    action: typeof result?.action === "string" ? result.action : "",
    hosts: [...hosts(env)], host: String(result?.hostname || "").toLowerCase(),
  });
}
