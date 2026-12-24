// The page holds both messages so they follow its language. Without this
// script the buttons stay hidden and the code remains selectable.
const search = document.getElementById("guide-search");
if (search) {
  const items = [...document.querySelectorAll("[data-guide-item]")];
  const groups = [...document.querySelectorAll("[data-guide-group]")];
  const empty = document.getElementById("guide-search-empty");
  const kinds = [...document.querySelectorAll("[data-guide-kind]")];
  const apply = () => {
    const query = search.value.trim().toLowerCase();
    const kind = kinds.find(button => button.getAttribute("aria-pressed") === "true")?.dataset.guideKind || "all";
    let shown = 0;
    for (const item of items) {
      const matchKind = kind === "all" || item.dataset.guideItem === kind;
      const matchText = !query || item.textContent.toLowerCase().includes(query);
      item.hidden = !(matchKind && matchText);
      if (!item.hidden) shown++;
    }
    for (const group of groups) {
      const nested = [...group.querySelectorAll("[data-guide-item]")];
      const kindOk = kind === "all" || group.dataset.guideGroup === kind || group.dataset.guideItem === kind;
      const textOk = !query || group.textContent.toLowerCase().includes(query);
      if (kindOk && textOk && query) {
        for (const item of nested) {
          if (kind === "all" || item.dataset.guideItem === kind) item.hidden = false;
        }
      }
      group.hidden = !(kindOk && (textOk || nested.some(item => !item.hidden)));
    }
    shown = items.filter(item => !item.hidden).length;
    if (empty) empty.hidden = shown !== 0 || (!query && kind === "all");
  };
  search.addEventListener("input", apply);
  for (const button of kinds) {
    button.addEventListener("click", () => {
      for (const other of kinds) other.setAttribute("aria-pressed", other === button ? "true" : "false");
      apply();
    });
  }
  const reveal = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = id && document.getElementById(id);
    if (!target) return;
    target.hidden = false;
    target.closest("[data-guide-group]")?.removeAttribute("hidden");
    target.closest("[data-guide-item]")?.removeAttribute("hidden");
  };
  addEventListener("hashchange", reveal);
  reveal();
}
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
