const form = document.querySelector("#waitlist form");
const submit = form.querySelector("button");

function show(state) {
  for (const message of form.querySelectorAll("[data-state]")) {
    message.hidden = message.dataset.state !== state;
  }
  submit.disabled = state === "loading" || state === "success";
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  if (!fields.name.trim()) return show("invalid");
  show("loading");
  try {
    const response = await fetch(form.action, {
      method: "POST", credentials: "omit", redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, language: document.documentElement.lang }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (response.ok && result.ok === true && result.data?.request?.status === "pending") {
      form.reset();
      show("success");
    } else {
      show(result.error === "INVALID_INPUT" || response.status === 400 ? "invalid" : "error");
    }
  } catch {
    show("error");
  }
});
submit.disabled = false;
