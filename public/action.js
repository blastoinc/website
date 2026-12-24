// Forms own their live messages and can require a fresh challenge before retry.
// Drive the Blasto UI button states without replaying a submission.
export function actionState(button, state, lock = false) {
  const busy = state === "busy";
  button.disabled = busy || lock;
  if (busy) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
  if (state) button.dataset.state = state;
  else delete button.dataset.state;
}
