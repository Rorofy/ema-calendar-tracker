// Chrome runs this file as a service worker; Firefox runs it as a background
// page where the manifest has already loaded shared.js.
if (typeof importScripts === "function") importScripts("shared.js");

const ALARM = "check-registrations";
const CHECK_EVERY_MINUTES = 6 * 60;

function stripTags(html) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

// Service workers have no DOMParser, so the calendar's rows are read with patterns:
// each row is a <div class="TCTT_ligne..."> holding one <p> per column.
function parseCalendar(html) {
  const tournaments = [];
  let monthHeader = null;
  let monthText = "";
  for (const chunk of html.split('<div class="TCTT_ligne').slice(1)) {
    const cells = [...chunk.matchAll(/<p class="([^"]*)"[^>]*>([\s\S]*?)<\/p>/g)];
    if (cells[0]?.[1] === "TCTT_contenuEntete_150C") {
      monthText = stripTags(cells[0][2]);
      monthHeader = parseMonthHeader(monthText);
      continue;
    }
    if (cells[0]?.[1] !== "contenuCelluleG" || !monthHeader || cells.length < 6) continue;
    const [name, rules, days, place, , registration] = cells.map((cell) => stripTags(cell[2]));
    tournaments.push({
      key: tournamentKey(name, days),
      name,
      rules,
      place,
      when: `${days} ${monthText}`,
      registrationStart: parseRegistrationStart(registration),
    });
  }
  return tournaments;
}

async function check() {
  const { alerts } = await chrome.storage.local.get("alerts");
  if (!alerts?.enabled) return;
  let html;
  try {
    const response = await fetch(EMA_CALENDAR_URL, { cache: "no-store" });
    if (!response.ok) return;
    html = await response.text();
  } catch {
    return; // Offline or site down: the next alarm tries again.
  }
  const now = new Date();
  const since = new Date(alerts.since);
  const notified = new Set(alerts.notified);
  for (const t of parseCalendar(html)) {
    const opened = t.registrationStart && t.registrationStart <= now && t.registrationStart >= since;
    const wanted = alerts.rules === "All" || t.rules === alerts.rules;
    if (!opened || !wanted || notified.has(t.key)) continue;
    chrome.notifications.create(t.key, {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "Registration is open",
      message: `${t.name}\n${t.rules} · ${t.place} · ${t.when}`,
    });
    notified.add(t.key);
  }
  // Re-read so a settings change made from the popup during the fetch is kept.
  const latest = (await chrome.storage.local.get("alerts")).alerts;
  await chrome.storage.local.set({ alerts: { ...latest, notified: [...notified] } });
}

// Chrome may drop alarms when the browser restarts, so they are set again at startup.
function schedule() {
  chrome.alarms.create(ALARM, { periodInMinutes: CHECK_EVERY_MINUTES });
  check();
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) check();
});
chrome.runtime.onMessage.addListener((message) => {
  if (message === "check") check();
});
chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.create({ url: EMA_CALENDAR_URL });
});
