importScripts("rules.js");

const sites = [
  { id: 1, domains: ["instagram.com", "instagr.am"], page: "/blocked.html?site=instagram" },
  { id: 2, domains: ["monkeytype.com"], page: "/blocked.html?site=monkeytype" },
  { id: 3, domains: ["music.youtube.com", "tv.youtube.com", "youtubekids.com", "youtube-nocookie.com"],
    page: "/blocked.html?site=youtube" }
];
const rules = sites.map(({ id, domains, page }) => ({
  id,
  action: { type: "redirect", redirect: { extensionPath: page } },
  condition: { requestDomains: domains, resourceTypes: ["main_frame"] }
}));
rules.push({
  id: 4,
  action: { type: "block" },
  condition: { requestDomains: ["youtube.com", "youtube-nocookie.com"],
    regexFilter: "/embed/", resourceTypes: ["sub_frame"] }
});
const ruleIds = rules.map(({ id }) => id);
const alarmName = "focus-transition";
const heartbeatName = "focus-clock";
const youtubePattern = "*://*.youtube.com/*";
const blockedPatterns = sites.flatMap(({ domains }) => domains.map((domain) => `*://*.${domain}/*`));
const matchesDomain = (host, domain) => host === domain || host.endsWith("." + domain);
const readSettings = async () => FocusHours.settings((await chrome.storage.local.get("settings")).settings);

let queue = Promise.resolve();
let previousState;
function refresh(checkOpenTabs = false) {
  const operation = queue.then(async () => {
    const now = new Date();
    const config = await readSettings();
    const status = FocusHours.status(config, now);
    const installed = await chrome.declarativeNetRequest.getSessionRules();
    if (status.active !== (installed.length > 0)) {
      await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: ruleIds,
        addRules: status.active ? rules : []
      });
    }

    const previous = previousState;
    previousState = status.active;
    const next = Math.min(status.nextStart.getTime(), status.nextEnd.getTime(),
      status.override?.until ?? Infinity);
    const alarm = await chrome.alarms.get(alarmName);
    if (!alarm || alarm.scheduledTime !== next) await chrome.alarms.create(alarmName, { when: next });
    if (!(await chrome.alarms.get(heartbeatName))) {
      await chrome.alarms.create(heartbeatName, { periodInMinutes: 0.5 });
    }
    await chrome.action.setBadgeText({ text: status.active ? "ON" : "" });
    if (status.active) await chrome.action.setBadgeBackgroundColor({ color: "#20634e" });

    if (status.active && (previous !== true || checkOpenTabs)) {
      const tabs = await chrome.tabs.query({ url: blockedPatterns });
      await Promise.allSettled(tabs.map(async (tab) => {
        const current = await chrome.tabs.get(tab.id);
        const target = current.pendingUrl ?? current.url;
        if (!target) return;
        const host = new URL(target).hostname;
        const site = sites.find(({ domains }) => domains.some((domain) => matchesDomain(host, domain)));
        if (site) await chrome.tabs.update(tab.id, { url: chrome.runtime.getURL(site.page.slice(1)) });
      }));
    }
    return status;
  });
  queue = operation.catch(console.error);
  return operation;
}

chrome.runtime.onInstalled.addListener(() => {
  refresh(true).catch(console.error);
  chrome.tabs.query({ url: youtubePattern }).then((tabs) => Promise.allSettled(tabs.map(async ({ id }) => {
    await chrome.scripting.insertCSS({ target: { tabId: id }, files: ["youtube.css"] });
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ["rules.js", "youtube.js"] });
  }))).catch(console.error);
});
chrome.runtime.onStartup.addListener(() => refresh(true).catch(console.error));
chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === alarmName || name === heartbeatName) refresh(true).catch(console.error);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) refresh(true).catch(console.error);
});
chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(`approved-${id}`).catch(console.error));
refresh().catch(console.error);

async function handleVideo(message, sender) {
  if (!sender.tab || sender.frameId !== 0 || !sender.url ||
      !matchesDomain(new URL(sender.url).hostname, "youtube.com") ||
      !/^[\w-]{11}$/.test(message.id)) return false;
  const config = await readSettings();
  const status = FocusHours.status(config);
  if (!status.active) return false;
  const key = `approved-${sender.tab.id}`;
  const stored = (await chrome.storage.session.get(key))[key];
  const videos = stored?.session === status.session ? stored.videos : [];
  if (message.type === "check-video") return videos.includes(message.id);

  const url = new URL(sender.url);
  const query = url.searchParams.get("search_query");
  if (url.pathname !== "/results" || !FocusHours.allowQuery(query, config) ||
      typeof message.title !== "string" || !FocusHours.allowResult(message.title, query, config.topics)) {
    return false;
  }
  await chrome.storage.session.set({
    [key]: { session: status.session, videos: [message.id, ...videos.filter((id) => id !== message.id)].slice(0, 50) }
  });
  return true;
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === "refresh") {
    refresh(true).then(() => respond(true), () => respond(false));
    return true;
  }
  if (message.type === "check-video" || message.type === "approve-video") {
    handleVideo(message, sender).then(respond, () => respond(false));
    return true;
  }
});
