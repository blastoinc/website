// Products menu in the shared header. Styles follow aria-expanded.
{
  const menu = document.querySelector(".nav-products");
  const button = menu.querySelector("button");
  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  const setOpen = open => button.setAttribute("aria-expanded", String(open));

  // Turn off the hover and focus fallback for visitors without JavaScript.
  menu.dataset.ready = "";

  button.addEventListener("click", () => setOpen(!isOpen()));
  button.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    setOpen(true);
    menu.querySelector("a").focus();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !isOpen()) return;
    setOpen(false);
    button.focus();
  });
  menu.addEventListener("focusout", event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener("pointerdown", event => {
    if (!menu.contains(event.target)) setOpen(false);
  });
  // The browser can restore this page as it was when the visitor goes back.
  addEventListener("pagehide", () => setOpen(false));
}
