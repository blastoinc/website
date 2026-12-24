const library = document.querySelector(".film-library");
if (library) {
  const player = library.querySelector("video");
  const source = player.querySelector("source");
  const tabs = [...library.querySelectorAll('[role="tab"]')];
  const chapters = library.querySelector(".film-chapters");
  const hashes = {
    short: "short", pitch: "short",
    medium: "medium", overview: "medium",
    long: "long", walkthrough: "long",
    "extra-long": "extra-long", "deep-dive": "extra-long"
  };
  let selected = tabs.find(tab => tab.getAttribute("aria-selected") === "true") || tabs[0];

  function showChapters(tab) {
    if (chapters) chapters.hidden = tab.dataset.video !== "extra-long";
  }

  function hashSlug() {
    return hashes[decodeURIComponent(location.hash.slice(1)).toLowerCase()] || "";
  }

  function writeHash(slug) {
    history.replaceState(null, "", "#" + slug);
  }

  function homePage() {
    return /^\/(?:es\/?)?$/.test(location.pathname);
  }

  function scrollToPlayer() {
    if (!homePage()) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    library.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  function select(tab, playAfter) {
    selected = tab;
    for (const item of tabs) {
      const on = item === tab;
      item.setAttribute("aria-selected", String(on));
      item.tabIndex = on ? 0 : -1;
    }
    player.pause();
    player.setAttribute("poster", tab.dataset.poster);
    player.setAttribute("aria-label", tab.textContent.trim());
    const panel = library.querySelector("#film-panel");
    if (panel) panel.setAttribute("aria-labelledby", tab.id);
    source.src = tab.dataset.src;
    const next = document.createElement("track");
    next.kind = "captions";
    next.srclang = "en";
    next.label = "English";
    next.src = tab.dataset.captions;
    next.default = true;
    player.querySelector("track").replaceWith(next);
    const start = () => {
      if (typeof playAfter === "number") {
        player.currentTime = playAfter;
        player.play();
      }
    };
    player.addEventListener("loadedmetadata", start, { once: true });
    player.load();
    showChapters(tab);
  }

  function choose(tab, playAfter) {
    select(tab, playAfter);
    writeHash(tab.dataset.video);
  }

  function applyHash() {
    const slug = hashSlug();
    if (!slug) return;
    const tab = tabs.find(item => item.dataset.video === slug);
    if (tab && tab !== selected) select(tab);
    if (decodeURIComponent(location.hash.slice(1)) !== slug) writeHash(slug);
    scrollToPlayer();
  }

  function move(index) {
    const tab = tabs[(index + tabs.length) % tabs.length];
    choose(tab);
    tab.focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => choose(tab));
    tab.addEventListener("keydown", event => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        move(index + 1);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        move(index - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        move(0);
      } else if (event.key === "End") {
        event.preventDefault();
        move(tabs.length - 1);
      }
    });
  });

  if (chapters) {
    chapters.addEventListener("click", event => {
      const button = event.target.closest("button[data-start]");
      if (!button) return;
      const start = Number(button.dataset.start);
      const deep = tabs.find(tab => tab.dataset.video === "extra-long");
      if (selected !== deep) choose(deep, start);
      else {
        player.currentTime = start;
        player.play();
      }
    });
  }

  window.addEventListener("hashchange", applyHash);
  applyHash();
  showChapters(selected);
}
