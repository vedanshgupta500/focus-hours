(() => {
  const blockedPage = chrome.runtime.getURL("blocked.html?site=monkeytype");
  let revision = 0;

  function enforce(settings) {
    if (FocusHours.status(settings).active) {
      location.replace(blockedPage);
      return;
    }
    reveal();
  }

  function reveal() {
    const showPage = () => document.documentElement.setAttribute("data-focus-hours-monkeytype", "available");
    if (document.documentElement) showPage();
    else document.addEventListener("DOMContentLoaded", showPage, { once: true });
  }

  async function readSchedule() {
    const request = ++revision;
    const { settings } = await chrome.storage.local.get("settings");
    if (request === revision) enforce(settings);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) {
      revision++;
      enforce(changes.settings.newValue);
    }
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) readSchedule().catch(reveal);
  });
  readSchedule().catch(reveal);
})();
