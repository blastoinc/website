// The page holds both messages so they follow its language. Without this
// script the buttons stay hidden and the code remains selectable.
for (const button of document.querySelectorAll("[data-copy]")) {
  const source = document.getElementById(button.dataset.copy);
  button.classList.add("btn", "btn-secondary");
  button.hidden = false;
  button.addEventListener("click", () => BlastoUI.runAction(button, async () => {
    try {
      await navigator.clipboard.writeText(source.textContent);
    } catch {
      getSelection().selectAllChildren(source);
      throw new Error(document.getElementById("copy-failed").textContent);
    }
  }, { successLabel: document.getElementById("copy-done").textContent }));
}
