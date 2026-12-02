const APP = "ema-calendar-tracker";
const status = document.getElementById("status");

function show(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function isTournamentKey(key) {
  return key.startsWith("t:");
}

function tournamentCount(data) {
  const count = Object.keys(data).filter(isTournamentKey).length;
  return `${count} tournament${count === 1 ? "" : "s"}`;
}

document.getElementById("export").addEventListener("click", async () => {
  const data = await chrome.storage.sync.get(null);
  const backup = { app: APP, format: 1, exportedAt: new Date().toISOString(), data };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  link.download = `${APP}-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  show(`Exported ${tournamentCount(data)}.`);
});

// Accepts this page's backup files and a bare storage dump such as
// JSON.stringify(await chrome.storage.sync.get(null)) from the extension's console.
function readBackup(text) {
  const parsed = JSON.parse(text);
  const data = parsed?.app === APP ? parsed.data : parsed;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("not a backup");
  const entries = Object.entries(data).filter(([key, value]) =>
    isTournamentKey(key)
      ? value && typeof value === "object" && !Array.isArray(value)
      : typeof value === "string" || typeof value === "boolean");
  return Object.fromEntries(entries);
}

document.getElementById("import").addEventListener("change", async (event) => {
  const input = event.target;
  const [file] = input.files;
  input.value = "";
  if (!file) return;
  let data;
  try {
    data = readBackup(await file.text());
  } catch {
    show("This file is not an EMA Calendar Tracker backup.", true);
    return;
  }
  if (!Object.keys(data).some(isTournamentKey)) {
    show("This backup has no ticks or notes.", true);
    return;
  }
  try {
    await chrome.storage.sync.set(data);
  } catch (error) {
    show(`The backup could not be saved: ${error.message}`, true);
    return;
  }
  show(`Imported ${tournamentCount(data)}. Reload the calendar page to see them.`);
});
