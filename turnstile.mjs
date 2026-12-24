const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TOKEN_MAX = 2048;

function hosts(env) {
  const allowed = new Set(["blasto.dev", "www.blasto.dev"]);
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
  if (!siteKey || !secret) return { ok: false, status: 503, error: "TURNSTILE_UNAVAILABLE" };
  if (typeof token !== "string" || !token || token.length > TOKEN_MAX) {
    return { ok: false, status: 400, error: "TURNSTILE_REQUIRED" };
  }
  const expected = actions(expectedAction);
  if (!expected.size) return { ok: false, status: 503, error: "TURNSTILE_UNAVAILABLE" };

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
    return { ok: false, status: 403, error: "TURNSTILE_FAILED" };
  }
  if (result?.success !== true || !expected.has(result.action) || !hosts(env).has(String(result.hostname || "").toLowerCase())) {
    return { ok: false, status: 403, error: "TURNSTILE_FAILED" };
  }
  return { ok: true };
}
