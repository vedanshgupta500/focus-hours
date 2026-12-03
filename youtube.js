(() => {
  if (location.hostname === "consent.youtube.com") {
    const showConsent = () => { document.documentElement.dataset.focusHours = "off"; };
    if (document.documentElement) showConsent();
    else document.addEventListener("DOMContentLoaded", showConsent, { once: true });
    return;
  }
  if (globalThis.focusHoursYouTubeRunning) return;
  globalThis.focusHoursYouTubeRunning = true;

  const policy = globalThis.FocusHours;
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  const host = element("focus-hours-panel");
  const panel = host.attachShadow({ mode: "closed" });
  const stylesheet = new CSSStyleSheet();
  stylesheet.replaceSync(`
    :host { all: initial; position: fixed; inset: 0; z-index: 2147483000; display: block;
      overflow: auto; color: #192e26; background: #edf2ea; font: 16px/1.5 system-ui, sans-serif;
      visibility: visible; color-scheme: light; }
    :host([hidden]) { display: none; }
    :host([compact]) { inset: 0 0 auto; background: #edf2ea; border-bottom: 1px solid #cbd9ce; }
    *, *::before, *::after { box-sizing: border-box; }
    main { max-width: 740px; margin: auto; padding: clamp(28px, 8vh, 86px) 24px 40px; }
    header { max-width: 900px; height: 67px; padding: 8px 16px; margin: auto; }
    h1 { margin: 12px 0 10px; font-weight: 690; font-size: clamp(30px, 6vw, 48px);
      line-height: 1.08; letter-spacing: -.04em; }
    p { margin: 0 0 20px; color: #465b50; }
    .brand { color: #216047; font-size: 13px; font-weight: 750; letter-spacing: .03em; }
    form { display: flex; align-items: center; gap: 8px; margin: 0; }
    form input { font: inherit; flex: 1; min-width: 0; padding: 11px 14px; background: #fff;
      color: #192e26; border: 1px solid #a9bfb1; border-radius: 9px; }
    button { font: inherit; border: 0; border-radius: 9px; font-weight: 670; cursor: pointer;
      min-height: 44px; padding: 0 16px; color: #fff; background: #205d49; }
    button:hover { background: #164434; }
    button:focus-visible, input:focus-visible { outline: 3px solid #37836b; outline-offset: 2px; }
    button:disabled { opacity: .6; cursor: wait; }
    .status { margin-top: 12px; min-height: 24px; font-size: 14px; }
    .results { display: grid; gap: 8px; padding: 0; margin: 12px 0 0; list-style: none; }
    .result { width: 100%; background: #fafcf9; color: #203b2f; padding: 12px 16px;
      text-align: left; border: 1px solid #d3dfd5; overflow-wrap: anywhere; }
    .result:hover { background: #deebe1; }
    .channel { display: block; font-size: 13px; font-weight: 450; color: #4b6356; }
  `);
  panel.adoptedStyleSheets = [stylesheet];

  let config = policy.defaults;
  let loaded = false;
  let pageMode;
  let stateKey;
  let lastUrl;
  let resultTimer;
  let boundaryTimer;
  let resultList;
  let feedback;
  let displayedResults = "";
  let loadStarted;

  function setMode(mode) {
    pageMode = mode;
    document.documentElement.dataset.focusHours = mode;
    host.hidden = mode === "off";
    host.toggleAttribute("compact", mode === "watch");
    if (mode === "gate") document.querySelectorAll("video, audio").forEach((media) => media.pause());
  }

  function searchBox(query, compact) {
    const form = element("form");
    form.setAttribute("role", "search");
    const input = element("input");
    input.type = "search";
    input.maxLength = 180;
    input.required = true;
    input.placeholder = "Try “how to build a React project”";
    input.setAttribute("aria-label", "Learning search");
    input.value = query ?? "";
    const submit = element("button", "Search");
    submit.type = "submit";
    form.append(input, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = input.value.trim();
      if (!policy.allowQuery(query, config)) {
        const message = config.requireTopic ? "Include one of the work topics you saved in Focus Hours." :
          "Use a specific learning goal, such as “Python API tutorial”, or add a work topic in Focus Hours.";
        if (!compact) feedback.textContent = message;
        input.setCustomValidity(message);
        input.reportValidity();
        return;
      }
      const url = new URL("/results", location.origin);
      url.searchParams.set("search_query", query);
      location.assign(url);
    });
    input.addEventListener("input", () => input.setCustomValidity(""));
    return form;
  }

  function showGate({ title, detail, query = "", search = false }) {
    setMode("gate");
    const layout = element("main");
    const heading = element("h1", title);
    const description = element("p", detail);
    feedback = element("p", "", "status");
    feedback.setAttribute("role", "status");
    resultList = element("ul", "", "results");
    resultList.setAttribute("aria-label", "Learning videos");
    layout.append(element("span", "Focus Hours", "brand"), heading, description,
      searchBox(query, false), feedback, resultList);
    panel.replaceChildren(layout);
    displayedResults = "";
    loadStarted = Date.now();
    if (search) scheduleResults();
  }

  function linkedVideo(anchor) {
    if (!anchor?.hasAttribute("href")) return null;
    const url = new URL(anchor.getAttribute("href"), location.origin);
    const id = url.searchParams.get("v");
    return url.origin === location.origin && url.pathname === "/watch" && /^[\w-]{11}$/.test(id ?? "")
      ? id : null;
  }

  function renderResults() {
    if (pageMode !== "gate" || location.pathname !== "/results") return;
    const query = new URL(location.href).searchParams.get("search_query");
    if (!policy.allowQuery(query, config)) return;
    const results = new Map();

    for (const card of document.querySelectorAll("ytd-video-renderer, ytm-video-with-context-renderer, yt-lockup-view-model")) {
      const anchor = card.querySelector("a#video-title[href], a.yt-lockup-metadata-view-model__title[href], a.compact-media-item-metadata-content[href], h3 a[href*='/watch']");
      const id = linkedVideo(anchor);
      const title = anchor?.getAttribute("title")?.trim() || anchor?.textContent.trim();
      if (!id || !title || results.has(id) || !policy.allowResult(title, query, config.topics)) continue;
      const channel = card.querySelector("#channel-name a, .yt-content-metadata-view-model__metadata-row a")?.textContent.trim();
      results.set(id, { title, channel });
      if (results.size >= 24) break;
    }

    if (!results.size) {
      const waiting = Date.now() - loadStarted < 6500;
      feedback.textContent = waiting ? "Looking for learning videos…" :
        "No matching learning videos appeared. Try a more specific search.";
      if (waiting && !resultTimer) {
        resultTimer = setTimeout(() => { resultTimer = null; renderResults(); }, 6600);
      }
    } else {
      feedback.textContent = `${results.size} matching ${results.size === 1 ? "video" : "videos"}`;
    }
    const signature = JSON.stringify([...results]);
    if (signature === displayedResults) return;
    displayedResults = signature;
    const items = Array.from(results, ([id, { title, channel }]) => {
      const item = element("li");
      const button = element("button", title, "result");
      button.type = "button";
      if (channel) button.append(element("span", channel, "channel"));
      button.addEventListener("click", async () => {
        button.disabled = true;
        const allowed = await chrome.runtime.sendMessage({ type: "approve-video", id, title }).catch(() => false);
        if (allowed) {
          location.assign("/watch?v=" + encodeURIComponent(id));
        } else {
          button.disabled = false;
          feedback.textContent = "This video couldn’t be opened. Try another result.";
        }
      });
      item.append(button);
      return item;
    });
    resultList.replaceChildren(...items);
  }

  function scheduleResults() {
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => { resultTimer = null; renderResults(); }, 160);
  }

  function disableAutoplay() {
    if (pageMode !== "watch") return;
    const toggle = document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]');
    if (toggle) toggle.click();
  }

  async function apply() {
    if (!loaded || !document.body) return;
    if (host.parentNode !== document.body) document.body.append(host);
    const status = policy.status(config);
    const url = new URL(location.href);
    const key = JSON.stringify([status.active, status.session, url.href, config.topics, config.requireTopic]);
    if (key === stateKey) return;
    stateKey = key;
    if (!status.active) {
      setMode("off");
      return;
    }

    if (url.pathname === "/results") {
      const query = url.searchParams.get("search_query") ?? "";
      if (!policy.allowQuery(query, config)) {
        showGate({ title: "Search for something you’re learning",
          detail: config.requireTopic ? "Include one of the work topics you saved in Focus Hours." :
            "Try a tutorial, a course, or a question about the project you’re working on.", query });
        return;
      }
      showGate({ title: "Learning videos", detail: "Results are filtered for your search and learning cues in the title.",
        query, search: true });
      return;
    }

    if (url.pathname === "/watch" && /^[\w-]{11}$/.test(url.searchParams.get("v") ?? "")) {
      setMode("gate");
      panel.replaceChildren();
      const allowed = await chrome.runtime.sendMessage({
        type: "check-video", id: url.searchParams.get("v")
      }).catch(() => false);
      if (key !== stateKey) return;
      if (allowed) {
        const bar = element("header");
        bar.append(searchBox("", true));
        panel.replaceChildren(bar);
        setMode("watch");
        disableAutoplay();
        return;
      }
      showGate({ title: "Open a video from a learning search",
        detail: "During focus hours, videos open from the filtered results in this tab." });
      return;
    }

    showGate({ title: "What are you learning?",
      detail: config.requireTopic ? "Include one of the work topics you saved in Focus Hours." :
        "Search for a tutorial, a course, or a specific question about your work." });
  }

  function updateClock() {
    clearTimeout(boundaryTimer);
    const { nextStart, nextEnd, override } = policy.status(config);
    const next = Math.min(nextStart.getTime(), nextEnd.getTime(), override?.until ?? Infinity);
    boundaryTimer = setTimeout(updateClock, Math.max(20, next - Date.now() + 20));
    void apply();
  }

  document.addEventListener("play", (event) => {
    if (pageMode !== "off" && pageMode !== "watch" && event.target instanceof HTMLMediaElement) {
      event.target.pause();
    }
  }, true);

  function checkPage() {
    if (lastUrl !== location.href) {
      lastUrl = location.href;
      void apply();
    }
    if (pageMode === "watch") disableAutoplay();
  }

  const observer = new MutationObserver(() => {
    if (pageMode === "gate" && location.pathname === "/results" && !resultTimer) scheduleResults();
    if (pageMode === "watch") disableAutoplay();
  });

  function startObserving() {
    if (!document.body) return;
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    void apply();
  }

  if (document.body) startObserving();
  else document.addEventListener("DOMContentLoaded", startObserving, { once: true });
  for (const event of ["yt-navigate-start", "yt-navigate-finish", "popstate", "pageshow"]) {
    window.addEventListener(event, checkPage, true);
  }
  document.addEventListener("visibilitychange", updateClock);
  setInterval(() => { checkPage(); void apply(); }, 1000);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) {
      config = policy.settings(changes.settings.newValue);
      loaded = true;
      updateClock();
    }
  });
  chrome.storage.local.get("settings").then((data) => {
    config = policy.settings(data.settings);
    loaded = true;
    updateClock();
  }).catch(() => {
    loaded = true;
    updateClock();
  });
})();
