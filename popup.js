const $ = (id) => document.getElementById(id);
const toggle = $("toggle");
const automatic = $("automatic");
const notice = $("notice");
const form = $("settings");
const save = $("save");
const start = $("start");
const end = $("end");
const topics = $("topics");
const requireTopic = $("require-topic");
const formatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
let config;
let pending = false;
let loaded = false;

function render() {
  const status = FocusHours.status(config);
  $("state").textContent = status.active ? "Focus on" : "Focus off";
  $("state").dataset.active = String(status.active);
  let summary = status.active
    ? `Blocks lift at ${formatTime.format(status.nextEnd)}.`
    : `Focus resumes at ${formatTime.format(status.nextStart)}.`;
  if (status.override?.mode === "focus") {
    summary = `Manual focus until ${formatTime.format(status.override.until)}.`;
  }
  if (status.override?.mode === "pause") {
    summary = `Paused until ${formatTime.format(status.override.until)}.`;
  }
  $("summary").textContent = summary;
  toggle.textContent = status.active ? "Pause until next start" : "Focus for 1 hour";
  toggle.disabled = pending;
  automatic.hidden = !status.override;
  automatic.disabled = pending;
  save.disabled = pending;
}

async function persist(value, confirmation) {
  pending = true;
  render();
  notice.textContent = "";
  try {
    await chrome.storage.local.set({ settings: value });
    config = value;
    const applied = await chrome.runtime.sendMessage({ type: "refresh" });
    notice.textContent = applied ? confirmation : "Saved. Chrome is still applying the change.";
  } catch {
    notice.textContent = "Couldn’t apply the change. Try again.";
  } finally {
    pending = false;
    render();
  }
}

toggle.addEventListener("click", () => {
  const now = new Date();
  const status = FocusHours.status(config, now);
  const override = status.active
    ? { mode: "pause", until: status.nextStart.getTime() }
    : { mode: "focus", until: now.getTime() + 60 * 60 * 1000 };
  void persist({ ...config, override }, status.active ? "Focus paused." : "Manual focus started.");
});
automatic.addEventListener("click", () => void persist({ ...config, override: null }, "Schedule restored."));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (start.value === end.value) {
    end.setCustomValidity("Choose a different end time.");
    end.reportValidity();
    return;
  }
  if (requireTopic.checked && !FocusHours.hasTopics(topics.value)) {
    topics.setCustomValidity("Enter at least one work topic or clear the requirement.");
    topics.reportValidity();
    return;
  }
  const scheduleChanged = config.start !== start.value || config.end !== end.value;
  void persist(FocusHours.settings({
    start: start.value, end: end.value, topics: topics.value,
    requireTopic: requireTopic.checked,
    override: scheduleChanged ? null : config.override
  }), "Settings saved.");
});
topics.addEventListener("input", () => topics.setCustomValidity(""));
requireTopic.addEventListener("change", () => topics.setCustomValidity(""));
for (const input of [start, end]) input.addEventListener("input", () => end.setCustomValidity(""));

function syncSettings(value) {
  const updated = FocusHours.settings(value);
  if (!loaded || start.value === config.start) start.value = updated.start;
  if (!loaded || end.value === config.end) end.value = updated.end;
  if (!loaded || topics.value === config.topics) topics.value = updated.topics;
  if (!loaded || requireTopic.checked === config.requireTopic) requireTopic.checked = updated.requireTopic;
  config = updated;
  loaded = true;
  render();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) syncSettings(changes.settings.newValue);
});
chrome.storage.local.get("settings").then((data) => {
  if (!loaded) syncSettings(data.settings);
  setInterval(render, 1000);
}).catch(() => { notice.textContent = "Couldn’t read settings. Reopen Focus Hours to retry."; });
