import { actionState } from "./action.js";
import { renderTurnstile, resetTurnstile, turnstileToken, whenTurnstile } from "./turnstile.js";

const form = document.querySelector("#waitlist form");
const submit = form.querySelector("button");
whenTurnstile(renderTurnstile);

function show(state) {
  for (const message of form.querySelectorAll("[role=status] [data-state]")) {
    message.hidden = message.dataset.state !== state;
  }
  const feedback = state === "loading" ? "busy" : state === "success" ? "success" : "error";
  actionState(submit, feedback, state === "success");
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  if (!fields.name.trim()) return show("invalid");
  const token = turnstileToken(form);
  if (!token) return show("challenge");
  show("loading");
  try {
    const response = await fetch(form.action, {
      method: "POST", credentials: "omit", redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, "cf-turnstile-response": token, language: document.documentElement.lang }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (response.ok && result.ok === true && result.data?.request?.status === "pending") {
      form.reset();
      resetTurnstile(form);
      show("success");
    } else {
      resetTurnstile(form);
      show(result.error === "INVALID_INPUT" ? "invalid" : result.error === "TURNSTILE_UNAVAILABLE" ? "unavailable" :
        ["TURNSTILE_REQUIRED", "TURNSTILE_FAILED"].includes(result.error) ? "challenge" : "error");
    }
  } catch {
    resetTurnstile(form);
    show("error");
  }
});
submit.disabled = false;
