# EMA Calendar Tracker

A browser extension for the [EMA tournament calendar](http://mahjong-europe.org/ranking/Calendar.html) of the European Mahjong Association. It adds filters, personal tracking columns, notes, map and calendar links, a "New" badge, and an optional alert when a tournament's registration opens.

Everything you tick or write stays in your own browser profile. Nothing is sent to the EMA site.

![Filters and tracking columns on the EMA calendar](docs/screenshots/overview.png)

## Download

Get the latest `ema-calendar-tracker-<version>.zip` from the [Releases page](../../releases/latest).

**Chrome, Edge, Brave, Opera, Vivaldi**

1. Unzip the file into a folder you will keep (the browser loads the extension from it).
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.
4. Open the [EMA calendar](http://mahjong-europe.org/ranking/Calendar.html).

To update, unzip the new release over the same folder and click the reload arrow on the extension's card. Ticks, notes and settings are kept: the manifest's `key` gives the extension the same ID (`hfidecddfpdjfkodpeicogaeniphhklc`) whatever folder it is loaded from, and the browser stores its data under that ID. Do not click **Remove** to update: removing an extension deletes its data.

**Firefox** (140 or later)

Download the `.xpi` from the release and open it with Firefox (or drag it onto a Firefox window), then confirm the installation. The `.xpi` is signed by Mozilla as an unlisted add-on, so it stays installed across restarts. Firefox does not update it automatically: install the next release's `.xpi` the same way; ticks and notes are kept.

For testing without a signed file: `about:debugging#/runtime/this-firefox` > **Load Temporary Add-on** > pick `manifest.json`. Firefox removes a temporary add-on when it restarts, but keeps its data for the next time it is loaded.

## Features

### Filters

![Filter panel](docs/screenshots/filters.png)

| Filter | Options |
| --- | --- |
| Rules | All, Riichi, MCR |
| Length | All, 1 day, 2+ days |
| Registration | All, Started (opening date passed), Not yet, No date |
| Country | Every country that appears on the calendar, read from the flags |
| Show | All, Mine (at least one tick), plus a **Hide past tournaments** switch |

Filters combine, each button shows how many tournaments it matches, and the large number on the right counts what is currently shown. Month headings with nothing left under them are hidden. Your choices are remembered.

### Personal tracking

Four columns on the right of the table:

- **Registered**, **Paid**, **Confirmed**: checkboxes. A registered row turns yellow; registered and paid turns green.
- **Note**: a button that opens a small text box, resizable in both directions. Notes save as you type; the icon fills in when a note exists and the text shows on hover.

![Note on a tournament](docs/screenshots/note.png)

The **Mine** filter then lists only the tournaments you track:

![Mine filter](docs/screenshots/mine.png)

### Links and badges

- **Country names**: hover a flag to see the country.
- **Google Maps**: click the place or the flag to open the city in Google Maps. A cruise has no link.
- **Google Calendar**: the calendar icon next to each name opens Google Calendar with an all-day event already filled in (name, dates, place, the tournament's website).
- **New**: tournaments that appeared on the calendar in the last 7 days get a badge. The first visit after installing marks everything as already seen.

### Registration alerts

![Settings popup](docs/screenshots/popup.png)

Click the extension's icon in the toolbar to turn alerts on and choose All, Riichi only or MCR only. While the browser is open, the extension reads the EMA calendar every 6 hours and shows a notification when a tournament's registration opening date has arrived. Only openings from the day you turn alerts on are announced, and each tournament is announced once. Clicking the notification opens the calendar.

### Backup

![Backup page](docs/screenshots/backup.png)

The popup's **Back up or restore ticks and notes** link opens a page where you can:

- **Export to a file**: saves your ticks, notes and filter choices as `ema-calendar-tracker-backup-<date>.json`.
- **Import a file**: adds a backup's tournaments to the ones already in the browser. A tournament present in both takes the backup's ticks and note.

Use it to keep a copy, move to another browser (Chrome to Firefox, for example), or restore after removing the extension. Import also accepts a plain dump made in the extension's console with `JSON.stringify(await chrome.storage.sync.get(null))`.

### Wider layout

The site's 980px page is widened to 1200px (header and menu bar included) so dates and places stay on one line next to the extra columns. On smaller windows it shrinks back, never below the original 980px.

![Widened header](docs/screenshots/header.png)

## Privacy

- Ticks, notes and filter choices are stored with `chrome.storage.sync`: in your browser profile, synced to your other computers if browser sync is on (the fixed extension ID makes every computer's copy the same extension).
- The "already seen" list for the New badge and the alert settings are stored locally on each computer.
- The only network request the extension makes itself is reading the EMA calendar page, and only when alerts are on. Maps and Calendar open only when you click them.

Permissions: `storage` (ticks and notes), `alarms` (the 6-hour check), `notifications` (alerts), and access to `mahjong-europe.org` (the page itself and the alert check).

## How it works

| File | Role |
| --- | --- |
| `manifest.json` | Manifest V3; declares a service worker for Chromium and background scripts for Firefox. Its `key` (Chromium) and `browser_specific_settings.gecko.id` (Firefox) fix the extension's ID, so stored data survives updates. |
| `shared.js` | Parsing shared by the page and the background: month headings, day ranges, registration dates, tournament keys. |
| `content.js` / `content.css` | Everything on the calendar page: filters, columns, notes, links, badges, layout. |
| `background.js` | Alert checker: fetches the calendar, parses it, sends notifications. |
| `popup.html` / `popup.js` / `popup.css` | Alert settings, and the link to the backup page. |
| `options.html` / `options.js` | Backup page: export and import. It opens in a tab because a file picker closes a toolbar popup. |
| `icons/` | Extension icons. |

The EMA page has no tournament ids, so a tournament is identified by its name and day range (for example `Hannover open 2026|12-13`). If the EMA renames a tournament or changes its days, its ticks and note no longer match.

Registration dates are read from the formats the calendar uses: `15th June 2026`, `December 1st, 2026` and `March 2027` (taken as the 1st).

Chromium loads an extension's CSS before the site's own stylesheets, so the layout rules use selectors that are strictly more specific than the site's.

The EMA site only answers over plain HTTP. The manifest sets its own `content_security_policy` because Firefox's default Manifest V3 policy includes `upgrade-insecure-requests`, which would turn the alert checker's request into an HTTPS request that fails.

## Development

Load the repository folder itself with **Load unpacked**, edit, then click the reload arrow on the extension's card and reload the calendar.

To publish a release, bump `version` in `manifest.json`, commit, and push a matching tag:

```sh
git tag v1.4.0
git push origin v1.4.0
```

The [release workflow](.github/workflows/release.yml) zips the extension files for Chromium, lints a Firefox build with `web-ext`, has it signed on addons.mozilla.org as an unlisted add-on, and attaches the `.zip` and the signed `.xpi` to a GitHub release for that tag. Signing needs two repository secrets, `AMO_API_KEY` and `AMO_API_SECRET`, from [your AMO API credentials](https://addons.mozilla.org/developers/addon/api/key/); without them the release only has the `.zip`.

## License

[MIT](LICENSE)
