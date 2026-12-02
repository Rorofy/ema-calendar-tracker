const DEFAULTS = { enabled: false, rules: "All", since: 0, notified: [] };

const enabled = document.getElementById("enabled");
const rules = document.getElementById("rules");
const rulesRow = document.getElementById("rules-row");

// Merges into the stored settings so the background's list of sent alerts is kept.
async function update(patch) {
  const { alerts } = await chrome.storage.local.get("alerts");
  await chrome.storage.local.set({ alerts: { ...DEFAULTS, ...alerts, ...patch } });
}

async function load() {
  const { alerts } = await chrome.storage.local.get("alerts");
  const settings = { ...DEFAULTS, ...alerts };
  enabled.checked = settings.enabled;
  rules.value = settings.rules;
  rulesRow.classList.toggle("off", !settings.enabled);
}

enabled.addEventListener("change", async () => {
  rulesRow.classList.toggle("off", !enabled.checked);
  // Only registrations opening from today on are announced, not the backlog.
  const patch = enabled.checked
    ? { enabled: true, since: new Date().setHours(0, 0, 0, 0) }
    : { enabled: false };
  await update(patch);
  if (enabled.checked) chrome.runtime.sendMessage("check");
});

rules.addEventListener("change", () => update({ rules: rules.value }));

document.getElementById("backup").addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
  window.close();
});

load();
