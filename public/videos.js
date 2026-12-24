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

  function play(start = 0) {
    // Before metadata arrives, currentTime sets the default playback start.
    player.currentTime = start;
    player.play().catch(() => {});
  }

  function select(tab, playAfter, userGesture = false) {
    if (tab === selected) return;
    const wasPlaying = !player.paused && !player.ended;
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
    const track = player.querySelector("track");
    const next = document.createElement("track");
    next.kind = "captions";
    next.srclang = track.srclang;
    next.label = track.label;
    next.src = tab.dataset.captions;
    next.default = true;
    track.replaceWith(next);
    player.load();
    if (userGesture || wasPlaying || typeof playAfter === "number") play(playAfter);
    showChapters(tab);
  }

  function choose(tab, playAfter) {
    select(tab, playAfter, true);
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
      else play(start);
    });
  }

  window.addEventListener("hashchange", applyHash);
  applyHash();
  showChapters(selected);
}

const catalog = document.querySelector(".film-catalog");
if (catalog) {
  const search = catalog.querySelector("#film-search");
  const topics = [...catalog.querySelectorAll(".film-topic")];
  const groups = [...catalog.querySelectorAll(".film-catalog-group")];
  const cards = [...catalog.querySelectorAll(".film-card")];
  const empty = catalog.querySelector(".film-empty");
  const modal = catalog.querySelector("#film-modal");
  const player = catalog.querySelector("#film-modal-player");
  const title = catalog.querySelector("#film-modal-title");
  const close = catalog.querySelector(".film-modal-close");
  let topic = "all";

  function cardText(card) {
    return card.textContent.replace(/\s+/g, " ").trim().toLowerCase();
  }

  function applyFilters() {
    const query = (search.value || "").trim().toLowerCase();
    let visible = 0;
    for (const card of cards) {
      const topicOk = topic === "all" || card.dataset.topic === topic;
      const textOk = !query || cardText(card).includes(query);
      const show = topicOk && textOk;
      card.hidden = !show;
      if (show) visible += 1;
    }
    for (const group of groups) {
      group.hidden = ![...group.querySelectorAll(".film-card")].some(card => !card.hidden);
    }
    if (empty) empty.hidden = visible > 0;
  }

  function setTrack(src) {
    const next = document.createElement("track");
    next.kind = "captions";
    next.srclang = "en";
    next.label = "English";
    next.src = src;
    next.default = true;
    const current = player.querySelector("track");
    if (current) current.replaceWith(next);
    else player.appendChild(next);
  }

  function openCard(card) {
    const heading = card.querySelector("strong");
    if (title && heading) title.textContent = heading.textContent;
    player.pause();
    player.setAttribute("poster", card.dataset.poster);
    player.setAttribute("crossorigin", "anonymous");
    let source = player.querySelector("source");
    if (!source) {
      source = document.createElement("source");
      source.type = "video/mp4";
      player.appendChild(source);
    }
    source.src = card.dataset.src;
    setTrack(card.dataset.captions);
    player.load();
    if (typeof modal.showModal === "function") modal.showModal();
    else modal.setAttribute("open", "");
    player.play();
  }

  function closeModal() {
    player.pause();
    if (typeof modal.close === "function") modal.close();
    else modal.removeAttribute("open");
  }

  topics.forEach(button => {
    button.addEventListener("click", () => {
      topic = button.dataset.topic;
      for (const item of topics) item.setAttribute("aria-pressed", String(item === button));
      applyFilters();
    });
  });
  search.addEventListener("input", applyFilters);
  cards.forEach(card => card.addEventListener("click", () => openCard(card)));
  close.addEventListener("click", closeModal);
  modal.addEventListener("click", event => {
    if (event.target === modal) closeModal();
  });
  modal.addEventListener("close", () => player.pause());
  applyFilters();
}
