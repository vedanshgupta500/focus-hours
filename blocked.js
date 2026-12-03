const sites = {
  instagram: ["Instagram", "https://www.instagram.com/"],
  monkeytype: ["Monkeytype", "https://monkeytype.com/"],
  youtube: ["This version of YouTube", "https://www.youtube.com/"]
};
const name = new URL(location.href).searchParams.get("site");
const site = Object.hasOwn(sites, name) ? sites[name] : null;
const heading = document.getElementById("heading");
const summary = document.getElementById("summary");
const nextLink = document.getElementById("continue");
const formatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
let config;
if (site) nextLink.href = site[1];

function render() {
  const status = FocusHours.status(config);
  heading.textContent = status.active ? `${site?.[0] ?? "This site"} is blocked` : "Focus is off";
  summary.textContent = status.active
    ? `Blocks lift at ${formatTime.format(status.override?.until ?? status.nextEnd)}. You can also pause focus from the Chrome toolbar.`
    : "You can return to the site now.";
  nextLink.hidden = status.active || !site;
}

chrome.storage.local.get("settings").then((data) => {
  config = data.settings;
  render();
  setInterval(render, 1000);
}).catch(console.error);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    config = changes.settings.newValue;
    render();
  }
});
