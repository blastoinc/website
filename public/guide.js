// Copy buttons for the language guide. The page holds both messages so they
// follow its language. Without this script the buttons stay hidden.
for (const button of document.querySelectorAll("[data-copy]")) {
  const label = button.textContent;
  const source = document.getElementById(button.dataset.copy);
  let timer;
  button.hidden = false;
  button.addEventListener("click", async () => {
    let message = "copy-done";
    try {
      await navigator.clipboard.writeText(source.textContent);
    } catch {
      // Clipboard access can be blocked. Select the code for a manual copy.
      getSelection().selectAllChildren(source);
      message = "copy-failed";
    }
    button.textContent = document.getElementById(message).textContent;
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = label; }, 1700);
  });
}
