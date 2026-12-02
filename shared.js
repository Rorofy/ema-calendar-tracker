// Text parsing shared by the page script and the background alert checker.

const EMA_CALENDAR_URL = "http://mahjong-europe.org/ranking/Calendar.html";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY_MS = 24 * 60 * 60 * 1000;

function monthIndex(text) {
  const lower = text.toLowerCase();
  return MONTHS.findIndex((name) => lower.includes(name));
}

// Month headers read "November 2026".
function parseMonthHeader(text) {
  const month = monthIndex(text);
  const year = text.match(/\b\d{4}\b/);
  return month < 0 || !year ? null : { year: Number(year[0]), month };
}

// Dates are day lists within the month header: "6", "14-15", "5-6-7-8".
// A list whose last day is smaller than its first ends in the next month.
function tournamentDates(monthHeader, daysText) {
  const days = daysText.trim().split("-").map(Number);
  const first = days[0];
  const last = days[days.length - 1];
  const start = new Date(monthHeader.year, monthHeader.month, first);
  const end = new Date(monthHeader.year, monthHeader.month + (last < first ? 1 : 0), last);
  return { start, end };
}

// Formats seen: "15th June 2026", "December 1st, 2026", "March 2027" (taken as the 1st), or blank.
function parseRegistrationStart(text) {
  const month = monthIndex(text);
  const year = text.match(/\b\d{4}\b/);
  if (month < 0 || !year) return null;
  const day = text.match(/\b(\d{1,2})(st|nd|rd|th)?\b/);
  return new Date(Number(year[0]), month, day ? Number(day[1]) : 1);
}

// The site has no ids. Some names carry no year ("Riichi Referee Seminar"),
// so the day range is added to keep next year's edition from inheriting the ticks.
function tournamentKey(name, daysText) {
  return `t:${name}|${daysText}`;
}
