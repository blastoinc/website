import { decide, facts, invoke, shapes } from "./blasto/blasto-runtime.mjs";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// blasto/turnstile.blasto holds the token, action and hostname rules.
export function turnstileToken(body) {
  return decide("token", { body: facts(body, shapes.token) });
}

export function injectTurnstileSiteKey(html, siteKey) {
  return invoke("siteKey", JSON.stringify({ html, key: typeof siteKey === "string" ? siteKey : "" }));
}

function hostname(url) {
  try { return new URL(url).hostname; } catch { return ""; }
}

export async function verifyTurnstile(token, env, ip, expectedAction) {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  const actions = [expectedAction ?? ""].flat();
  const check = decide("challenge", { configured: Boolean(env.TURNSTILE_SITE_KEY?.trim() && secret),
    size: typeof token === "string" ? token.length : 0, actions });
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
  return decide("verification", { result: facts(result, shapes.siteverify), actions,
    site: hostname(env.BLASTO_SITE_URL), hosts: env.TURNSTILE_HOSTNAMES || "" });
}
