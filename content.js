const FIELDS = [
  ["registered", "Registered"],
  ["paid", "Paid"],
  ["confirmed", "Confirmed"],
];
const NEW_FOR_MS = 7 * DAY_MS;
const SAVE_NOTE_AFTER_MS = 400;

const CALENDAR_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M8 8.5v3.5M6.25 10.25h3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

const NOTE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7l3 3v8H3z" fill="var(--emat-note-fill, none)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M5.5 8h5M5.5 10.75h5" stroke="var(--emat-note-lines, currentColor)" stroke-width="1.4" stroke-linecap="round"/></svg>';

const regionNames =new Intl.DisplayNames(["en"], { type: "region" });

// Flags are "Img/flag/16/<code>.png": ISO country codes, plus "European" for the EMA championship.
function countryName(flag) {
  const code = flag.getAttribute("src").match(/([^/]+)\.png$/)[1];
  return code.length === 2 ? regionNames.of(code.toUpperCase()) : code;
}

function readTournaments(rows) {
  const tournaments = [];
  let monthHeader = null;
  for (const row of rows) {
    const heading = row.querySelector(".TCTT_contenuEntete_150C");
    if (heading) monthHeader = parseMonthHeader(heading.textContent);
    if (!row.querySelector(".contenuCelluleG") || !monthHeader) continue;
    const cells = row.children;
    const name = cells[0].textContent.trim();
    const daysText = cells[2].textContent.trim();
    const flags = [...cells[0].querySelectorAll("img")];
    tournaments.push({
      row,
      key: tournamentKey(name, daysText),
      name,
      url: cells[0].querySelector("a")?.href,
      rules: cells[1].textContent.trim(),
      ...tournamentDates(monthHeader, daysText),
      place: cells[3].textContent.trim(),
      flags,
      country: flags.length ? countryName(flags[0]) : null,
      registrationStart: parseRegistrationStart(cells[5].textContent),
    });
  }
  return tournaments;
}

const allRows = [...document.querySelectorAll(".TCTT_lignes > div")];
const headerRow = allRows.find((row) => row.querySelector(".TCTT_contenuEntete_150"));
const tournaments = readTournaments(allRows);
const today = new Date(new Date().setHours(0, 0, 0, 0));

function durationOf(t) {
  return Math.round((t.end - t.start) / DAY_MS) + 1;
}

function registrationStarted(t) {
  return t.registrationStart !== null && t.registrationStart <= new Date();
}

function isPast(t) {
  return t.end < today;
}

// ---------- Place, country and calendar links ----------

function mapsQuery(t) {
  return t.country ? `${t.place}, ${t.country}` : t.place;
}

function mapsLink(query, content) {
  const link = document.createElement("a");
  link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  link.target = "_blank";
  link.rel = "noopener";
  link.className = "emat-map";
  link.title = `Open ${query} in Google Maps`;
  link.append(content);
  return link;
}

function addPlaceLinks(t) {
  for (const flag of t.flags) flag.title = countryName(flag);
  // A cruise has no fixed place to show.
  if (!t.place || /cruise/i.test(t.place)) return;
  const query = mapsQuery(t);
  const flag = t.flags[0];
  flag?.replaceWith(mapsLink(query, flag.cloneNode()));
  t.row.children[3].replaceChildren(mapsLink(query, t.place));
}

function calendarDate(date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
}

function googleCalendarUrl(t) {
  // All-day events take an exclusive end date.
  const dayAfterEnd = new Date(t.end.getFullYear(), t.end.getMonth(), t.end.getDate() + 1);
  const details = [t.url && `Tournament: ${t.url}`, `EMA calendar: ${EMA_CALENDAR_URL}`];
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: t.name,
    dates: `${calendarDate(t.start)}/${calendarDate(dayAfterEnd)}`,
    location: mapsQuery(t),
    details: details.filter(Boolean).join("\n"),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

// ---------- Ticks and notes ----------

const ticks = {};

function hasTick(t) {
  const saved = ticks[t.key];
  return Boolean(saved && FIELDS.some(([field]) => saved[field]));
}

function save(t) {
  chrome.storage.sync.set({ [t.key]: ticks[t.key] });
}

function paintRow(t) {
  const saved = ticks[t.key];
  t.row.classList.toggle("emat-registered", Boolean(saved.registered));
  t.row.classList.toggle("emat-paid", Boolean(saved.registered && saved.paid));
}

function addHeaderCells() {
  for (const label of [...FIELDS.map(([, label]) => label), "Note"]) {
    const cell = document.createElement("p");
    cell.className = `TCTT_contenuEntete_30 ${label === "Note" ? "emat-note-cell" : "emat-head"}`;
    cell.textContent = label;
    headerRow.append(cell);
  }
}

function addCheckboxCells(t, onTick) {
  const saved = ticks[t.key];
  for (const [field, label] of FIELDS) {
    const cell = document.createElement("p");
    cell.className = "contenuCelluleC emat-cell";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = Boolean(saved[field]);
    box.title = label;
    box.addEventListener("change", () => {
      saved[field] = box.checked;
      paintRow(t);
      save(t);
      onTick();
    });
    cell.append(box);
    t.row.append(cell);
  }
  paintRow(t);
}

function paintNoteButton(button, t) {
  const note = ticks[t.key].note;
  button.classList.toggle("emat-has-note", Boolean(note));
  button.title = note || "Add a note";
  button.setAttribute("aria-label", note ? `Edit the note for ${t.name}` : `Add a note for ${t.name}`);
}

const notePopover = buildNotePopover();

function buildNotePopover() {
  const pop = document.createElement("div");
  pop.className = "emat-pop";
  pop.hidden = true;
  const title = document.createElement("p");
  title.className = "emat-pop-title";
  const area = document.createElement("textarea");
  area.rows = 4;
  area.placeholder = "Hotel, price, who you go with...";
  pop.append(title, area);
  document.body.append(pop);
  return pop;
}

function openNote(button, t) {
  const pop = notePopover;
  const area = pop.querySelector("textarea");
  pop.querySelector(".emat-pop-title").textContent = t.name;
  area.value = ticks[t.key].note || "";
  let timer = null;
  const commit = () => {
    clearTimeout(timer);
    const note = area.value.trim();
    if (note) ticks[t.key].note = note;
    else delete ticks[t.key].note;
    save(t);
    paintNoteButton(button, t);
  };
  const close = () => {
    commit();
    pop.hidden = true;
    document.removeEventListener("mousedown", onOutside, true);
    document.removeEventListener("keydown", onEscape, true);
  };
  const onOutside = (event) => {
    if (!pop.contains(event.target) && !button.contains(event.target)) close();
  };
  const onEscape = (event) => {
    if (event.key !== "Escape") return;
    close();
    button.focus();
  };
  area.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(commit, SAVE_NOTE_AFTER_MS);
  };
  // Opens to the left of the button, which sits in the table's last column.
  pop.owner = button;
  pop.close = close;
  const box = button.getBoundingClientRect();
  pop.hidden = false;
  pop.style.top = `${box.bottom + window.scrollY + 4}px`;
  pop.style.left = `${box.right + window.scrollX - pop.offsetWidth}px`;
  area.focus();
  document.addEventListener("mousedown", onOutside, true);
  document.addEventListener("keydown", onEscape, true);
}

function addNoteCell(t) {
  const cell = document.createElement("p");
  cell.className = "contenuCelluleC emat-note-cell";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "emat-tool";
  button.innerHTML = NOTE_ICON;
  button.addEventListener("click", () => {
    if (!notePopover.hidden && notePopover.owner === button) notePopover.close();
    else openNote(button, t);
  });
  paintNoteButton(button, t);
  cell.append(button);
  t.row.append(cell);
}

function addNameExtras(t, isNew) {
  const cell = t.row.children[0];
  if (isNew) {
    const badge = document.createElement("span");
    badge.className = "emat-new";
    badge.textContent = "New";
    cell.append(badge);
  }
  const calendar = document.createElement("a");
  calendar.className = "emat-tool";
  calendar.innerHTML = CALENDAR_ICON;
  calendar.title = "Add to Google Calendar";
  calendar.setAttribute("aria-label", "Add to Google Calendar");
  calendar.href = googleCalendarUrl(t);
  calendar.target = "_blank";
  calendar.rel = "noopener";
  cell.prepend(calendar);
}

// ---------- Filters ----------

function countryOptions() {
  const names = [...new Set(tournaments.map((t) => t.country).filter(Boolean))].sort();
  return [["All", () => true], ...names.map((name) => [name, (t) => t.country === name])];
}

const FILTERS = [
  {
    key: "filter",
    label: "Rules",
    options: [
      ["All", () => true],
      ["Riichi", (t) => t.rules === "Riichi"],
      ["MCR", (t) => t.rules === "MCR"],
    ],
  },
  {
    key: "durationFilter",
    label: "Length",
    options: [
      ["All", () => true],
      ["1 day", (t) => durationOf(t) === 1],
      ["2+ days", (t) => durationOf(t) >= 2],
    ],
  },
  {
    key: "registrationFilter",
    label: "Registration",
    options: [
      ["All", () => true],
      ["Started", registrationStarted],
      ["Not yet", (t) => t.registrationStart !== null && !registrationStarted(t)],
      ["No date", (t) => t.registrationStart === null],
    ],
  },
  { key: "countryFilter", label: "Country", select: true, options: countryOptions() },
  {
    key: "mineFilter",
    label: "Show",
    options: [
      ["All", () => true],
      ["Mine", hasTick],
    ],
  },
];
const HIDE_PAST_KEY = "hidePast";

const view = { selected: {}, hidePast: false, counters: [], summary: document.createElement("p") };

function applyFilters() {
  const tests = FILTERS.map((filter) => new Map(filter.options).get(view.selected[filter.key]));
  for (const t of tournaments) {
    t.row.hidden = (view.hidePast && isPast(t)) || !tests.every((test) => test(t));
  }
  for (const [element, test, name] of view.counters) {
    const count = tournaments.filter(test).length;
    if (element.tagName === "OPTION") element.textContent = `${name} (${count})`;
    else element.textContent = count;
  }
  const shown = tournaments.filter((t) => !t.row.hidden).length;
  const total = document.createElement("strong");
  total.textContent = shown;
  view.summary.replaceChildren(total, `of ${tournaments.length} tournaments`);
  // A month header stays only if one of the tournaments under it is visible.
  let monthRow = null;
  let monthHasVisible = false;
  for (const row of allRows) {
    if (row.querySelector(".TCTT_contenuEntete_150C")) {
      if (monthRow) monthRow.hidden = !monthHasVisible;
      monthRow = row;
      monthHasVisible = false;
    } else if (row.querySelector(".contenuCelluleG") && !row.hidden) {
      monthHasVisible = true;
    }
  }
  if (monthRow) monthRow.hidden = !monthHasVisible;
}

function choose(filter, name) {
  view.selected[filter.key] = name;
  applyFilters();
  chrome.storage.sync.set({ [filter.key]: name });
}

function buildSegments(filter) {
  const segments = document.createElement("div");
  segments.className = "emat-seg";
  segments.setAttribute("role", "group");
  segments.setAttribute("aria-label", filter.label);
  for (const [name, test] of filter.options) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(name === view.selected[filter.key]));
    const count = document.createElement("span");
    count.className = "emat-count";
    view.counters.push([count, test, name]);
    button.append(name, count);
    button.addEventListener("click", () => {
      for (const b of segments.children) b.setAttribute("aria-pressed", String(b === button));
      choose(filter, name);
    });
    segments.append(button);
  }
  return segments;
}

function buildSelect(filter) {
  const select = document.createElement("select");
  select.className = "emat-select";
  select.setAttribute("aria-label", filter.label);
  for (const [name, test] of filter.options) {
    const option = document.createElement("option");
    option.value = name;
    option.selected = name === view.selected[filter.key];
    view.counters.push([option, test, name]);
    select.append(option);
  }
  select.addEventListener("change", () => choose(filter, select.value));
  return select;
}

function buildHidePastToggle() {
  const label = document.createElement("label");
  label.className = "emat-switch";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = view.hidePast;
  box.addEventListener("change", () => {
    view.hidePast = box.checked;
    applyFilters();
    chrome.storage.sync.set({ [HIDE_PAST_KEY]: box.checked });
  });
  label.append(box, document.createElement("span"), "Hide past tournaments");
  return label;
}

function buildFilterPanel() {
  const panel = document.createElement("div");
  panel.className = "emat-panel";
  for (const filter of FILTERS) {
    const label = document.createElement("span");
    label.className = "emat-label";
    label.textContent = filter.label;
    const control = document.createElement("div");
    control.className = "emat-control";
    control.append(filter.select ? buildSelect(filter) : buildSegments(filter));
    if (filter.key === "mineFilter") control.append(buildHidePastToggle());
    panel.append(label, control);
  }
  view.summary.className = "emat-summary";
  view.summary.style.gridRow = `1 / span ${FILTERS.length}`;
  panel.append(view.summary);
  return panel;
}

// ---------- New badge ----------

// The first visit marks everything as already seen, so only later additions get the badge.
async function newTournamentKeys() {
  const { seen } = await chrome.storage.local.get("seen");
  const now = Date.now();
  const firstSeen = seen || {};
  for (const t of tournaments) {
    if (!(t.key in firstSeen)) firstSeen[t.key] = seen ? now : 0;
  }
  await chrome.storage.local.set({ seen: firstSeen });
  return new Set(tournaments.filter((t) => now - firstSeen[t.key] < NEW_FOR_MS).map((t) => t.key));
}

async function start() {
  if (!headerRow || tournaments.length === 0) return;
  const [state, newKeys] = await Promise.all([chrome.storage.sync.get(null), newTournamentKeys()]);
  for (const filter of FILTERS) {
    const names = filter.options.map(([name]) => name);
    view.selected[filter.key] = names.includes(state[filter.key]) ? state[filter.key] : "All";
  }
  view.hidePast = Boolean(state[HIDE_PAST_KEY]);
  addHeaderCells();
  for (const t of tournaments) {
    ticks[t.key] = state[t.key] || {};
    addPlaceLinks(t);
    addNameExtras(t, newKeys.has(t.key));
    addCheckboxCells(t, applyFilters);
    addNoteCell(t);
  }
  document.querySelector(".Tableau_CertifiedTournament").before(buildFilterPanel());
  applyFilters();
}

start();
