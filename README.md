# Health Dashboard

A private, offline health dashboard that you install on an Android phone from Chrome. It tracks lab results, imported wearable data and a daily log, and it stores everything **on your device only**.

**Live app:** https://jljc79.github.io/H_APP-tracking/

## Privacy model

- **Your data never leaves the phone.** It is stored in the browser's IndexedDB storage for this app. There is no server, account or analytics, and the app never uploads your data. A Content-Security-Policy blocks requests to any other site, except Microsoft sign-in and OneDrive for the optional [OneDrive sync](#onedrive-sync-optional-advanced), which only *downloads* from the app's own OneDrive folder.
- **This repository contains code only.** It is public so it can be hosted free on GitHub Pages. Anyone who opens the site gets an empty app with its own separate storage. They cannot see yours.
- **Never commit real data.** `.gitignore` blocks backup files and CSVs outside `sample-data/`. The deploy workflow also refuses to publish if one slips in. Everything in `sample-data/` is fake.
- **The PIN is a screen lock, not encryption.** It hides the app when it opens and after 1 minute in the background. It does not protect against someone with full access to your unlocked phone. Use your phone's own screen lock too.
- **Backups are plain, unencrypted JSON.** Keep them somewhere private, such as your own cloud drive folder. Don't put them in a shared folder or in this repo.

## Install on Android

1. Open the live app link in **Chrome** on the phone.
2. Tap the **⋮** menu → **Install app** (on some versions **Add to Home screen** → **Install**).
3. Open it from the home screen icon. It runs full-screen and works with no connection.
4. Optional: in the app, go to **Settings → Load demo data** to explore with fake data, then **Remove demo data** when you're done. Demo data can only be loaded into an empty app, so it never mixes with your own.

Installing also lets Chrome mark the app's storage as *persistent*, so it isn't cleared automatically when the phone is low on space. **Settings → Storage** shows whether this is on.

**Updates:** the app updates itself the next time it's opened with a connection, and the new version is used from the following launch.

## Features

| Screen | What it does |
|---|---|
| **Overview** | Time range 1M / 6M / 1Y / All (remembered). Shows a backup reminder when the last backup is over 30 days old, today's log progress, the latest lab result for every test (whatever the time range) with out-of-range flags and the change since the previous result, tests due for a retest, and key metric tiles (latest, average, change against the previous period, sparkline). Star metrics on the Wearables or Log history screens to choose the tiles. |
| **Labs** | Add, edit and delete results (test, value, units, reference low/high, date, notes). A value can be a number or text such as `<5` or `Negative`; text results are listed but not charted. **+ Visit** enters every result from one doctor visit or lab report at once (see below). The list is grouped by test, flags High ▲ / Low ▼, shows the change since the previous result in the same units, and points out test names that look like duplicates. Each test has a trend chart (tap it to read a value) with the reference range shaded and out-of-range points in red, plus a data table for screen readers. Only results in the latest units are charted. A test can have a retest reminder (every 1 to 24 months) and can be renamed or merged into another test. |
| **Log** | Define your own fields: number (with unit and step), scale 1–10, yes/no, or text. The quick-entry screen has big buttons within thumb reach and saves on every tap. Tap a selected button again to clear it. History shows charts and yes/no rates. Fields can be reordered, archived (keeps history) or deleted. |
| **Wearables** | CSV import (several files at once, Samsung Health supported) with a column mapping you set once and the app saves (see below). One chart per metric, with units and an optional 7-day average line; tap a chart to read a value. Hide metrics you don't look at, rename/merge a metric, or delete all of its data. |
| **Settings** | Export/import backup, PIN lock, theme (system/light/dark), demo data, storage status, delete everything. |

## Back up your data

Because the data lives only on the phone, **uninstalling the app or clearing Chrome's site data deletes it.** Back up regularly:

1. **Settings → Export backup**. This downloads `health-backup-YYYY-MM-DD.json` to the phone's Downloads.
2. Move the file somewhere private, such as your personal Google Drive.
3. To restore, or to move to a new phone: install the app, then go to **Settings → Import a backup file** and pick the file.
   - **Merge** adds records to what's already there. A record with the same id (or the same metric and day) is updated.
   - **Replace** deletes the current data first.

Settings shows the date of your last backup, and Overview reminds you when it is more than 30 days old. The PIN is never included in a backup.

**Protected backups.** Under **Settings → Protect the backup with a passphrase** you can encrypt the file (AES-256-GCM, key from the passphrase by PBKDF2-SHA-256 with 310,000 iterations). It saves as `health-backup-YYYY-MM-DD-protected.json`. Importing it asks for the passphrase. Without the passphrase the file cannot be read, and the passphrase cannot be recovered, so keep it somewhere safe. The file looks like this:

```json
{ "format": "health-dashboard-encrypted-backup", "version": 1, "exportedAt": "…",
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 310000, "salt": "base64" },
  "cipher": { "name": "AES-GCM", "iv": "base64" },
  "data": "base64 of the encrypted backup JSON" }
```

## Backup / import file format

A backup is one UTF-8 JSON object. You can also prepare one elsewhere (in a spreadsheet, a script, or by hand) to bulk-load data. Rules:

- `format` must be `"health-dashboard-backup"` and `version` must be `1`.
- Every section is optional. Leave out the ones you don't need.
- Dates are `YYYY-MM-DD` strings.
- Numbers can be JSON numbers or numeric strings. `"5,6"` (comma decimal) is accepted.
- **Invalid records are skipped, not fatal.** Before importing, the app lists each skipped record and the reason.
- Unknown extra properties (such as `_comment`) are ignored.

```jsonc
{
  "format": "health-dashboard-backup",   // required, exactly this
  "version": 1,                           // required
  "exportedAt": "2025-03-01T09:00:00Z",   // optional, informational

  "labs": [{
    "id": "optional-any-string",          // optional; generated if missing. Same id = update on merge
    "test": "Vitamin D",                  // required
    "value": 68,                          // a number; or null/omitted with "text" below
    "text": "",                           // optional text result, e.g. "<5" or "Negative" (used when value is not a number;
                                          //   a non-numeric "value" string is also kept as text)
    "units": "nmol/L",                    // optional
    "low": 50,                            // optional reference low  (number or null)
    "high": 125,                          // optional reference high (number or null)
    "date": "2025-02-20",                 // required
    "notes": ""                           // optional
  }],

  "metrics": [{                           // wearable / daily values, one per metric per day
    "metric": "resting_hr",               // required; any name
    "date": "2025-02-28",                 // required
    "value": 58,                          // required, number
    "source": "my-script"                 // optional
  }],

  "logFields": [{
    "id": "mood",                         // optional; generated if missing (needed to reference by id)
    "name": "Mood",                       // required
    "type": "scale",                      // required: "number" | "scale" | "bool" | "text"
    "unit": "",                           // optional, for "number"
    "step": 1,                            // optional, +/− step for "number"
    "order": 0,                           // optional, position on quick entry
    "archived": false                     // optional
  }],

  "logEntries": [{
    "date": "2025-02-28",                 // required
    "fieldId": "mood",                    // a field id ...
    "field": "Mood",                      // ... OR a field name (case-insensitive); fields in the file or already in the app
    "value": 7                            // scale: whole number 1–10 · number: number · bool: true/false/"yes"/"no" · text: string
  }],

  "settings": {                           // optional
    "csvMappings": [],                    // saved CSV column mappings (as exported)
    "overviewKeys": ["metric:resting_hr", "log:mood"],  // starred overview tiles
    "labSchedule": { "Vitamin D": 6 },    // retest every N months (1–120), by test name
    "hiddenMetrics": ["steps"],           // wearable metrics hidden on the Wearables screen
    "metricsSmooth": true,                // show the 7-day average line
    "overviewRange": "1m",                // "1m" | "6m" | "1y" | "all"
    "metricsRange": "6m"
  }
}
```

One entry per field per day. Importing a second entry for the same day and field replaces the first.

**Sample file:** [`sample-data/fake-sample-backup.json`](sample-data/fake-sample-backup.json) uses every section, including log entries that reference fields by name. All its values are fake.

## Lab results from a visit
**Labs → + Visit** enters a whole lab report in one go. Enter the date and, if you like, the clinic or lab (saved in each result's notes). Then add one row per test: name, value, units and reference range.

- Pick a test you have entered before, and its units and range are filled in.
- **Repeat tests from a previous visit** adds a row for each test from that date, with units and ranges filled in. You type only the new values.
- Rows without a value are ignored, so you can leave tests that weren't done this time. A row with a value needs a test name, and the same test can't appear twice.
- **Save all** saves every row together.

## Wearable CSV import
Most wearable apps, and tools that read Health Connect or Google Fit, can export CSV. Go to **Wearables → Import CSV** and pick one or more files. Files are read on the phone and nothing is uploaded. Map each new kind of file once:

- **Column names are on:** some exports put a line of information above the column names. The app finds the real header row, and you can pick a different one.
- **Long layout:** one row per measurement, with a date column, a metric-name column and a value column ([example](sample-data/fake-wearable-long.csv)).
- **Wide layout:** one row per date and one column per metric. Tick the columns to import ([example](sample-data/fake-wearable-wide.csv)). Id, version, time and device columns aren't ticked by default.
- **Save as:** for each ticked column you can give the metric name to store it under. Pick an existing name from the list (for example `Steps` or `Heart rate avg (bpm)`) so new data joins the history you already have.
- **Date format:** `YYYY-MM-DD` (with or without a time), `DD/MM/YYYY`, `MM/DD/YYYY` or a Unix timestamp. The app guesses, and shows how it reads the first row so you can check.
- **Times are UTC:** converts times to your phone's local day before grouping by day. It's on by default when the file has a `time_offset` column (Samsung Health). When it's off, any time of day is ignored.
- **Several values on one day:** *Automatic* adds up steps, calories, distance and minutes, and averages everything else. You can also choose average, sum or last for all metrics.
- **Check** shows how many daily values each metric will get, and how many cells were unreadable, before anything is saved.

The mapping is saved under the file's exact header row. With **Import files with saved mappings automatically** on (the default), the next export from the same app imports with no questions asked. Turn it off to review each file. A summary of every file is shown at the end. Comma, semicolon and tab delimiters are all detected. Re-importing overlapping dates updates those days rather than duplicating them. If two sources name the same metric differently (for example `hrv_ms` and `HRV (ms)`), use **Rename / merge** on the Wearables screen.

### Samsung Health
1. On the phone, open **Samsung Health → ☰ / ⋮ → Settings → Download personal data** and confirm. (The menu wording varies a little between versions.)
2. The export lands in **Download/Samsung Health/** as a folder with one CSV per data type, such as `com.samsung.shealth.tracker.heart_rate.<date>.csv` or `com.samsung.shealth.step_daily_trend.<date>.csv`.
3. In this app, **Wearables → Import CSV**, open that folder and select the files you want (long-press to select several).
4. These files import with **built-in mappings**, no questions asked: daily steps (`step_daily_trend`, combined total only), heart rate (`tracker.heart_rate`), sleep (`shealth.sleep`, minutes converted to hours and counted on the day you wake up), weight, blood pressure, blood oxygen (`tracker.oxygen_saturation`), respiratory rate, skin temperature and stress. They are saved as `Steps`, `Distance (km)`, `Heart rate avg (bpm)`, `Sleep (hours)`, `Sleep score`, `Weight (kg)`, `Body fat (%)`, `BP systolic (mmHg)`, `BP diastolic (mmHg)`, `SpO2 (%)` and so on. Other Samsung files show the mapping form: the app skips Samsung's information line, drops the `com.samsung.health…` prefixes and ticks UTC.

HRV isn't imported: Samsung's `hrv` CSV holds no values (they are in the export's `jsons` folder).

Fake examples in the Samsung layout: [`fake-com.samsung.shealth.tracker.heart_rate…csv`](sample-data/fake-com.samsung.shealth.tracker.heart_rate.20250430120000.csv) and [`fake-com.samsung.shealth.step_daily_trend…csv`](sample-data/fake-com.samsung.shealth.step_daily_trend.20250430120000.csv).

## Files from OneDrive (no setup)
On Android, the app's file pickers can open files **straight from the OneDrive app**: tap **Browse** and choose **OneDrive**. Nothing needs registering, and the app only reads the files you pick.

- **Wearables → Import CSV:** select the new CSVs (built-in Samsung mappings import them straight away).
- **Labs → Import:** pick one or more lab results files (format below). Each file is **shown to you before saving**. Untick anything that doesn't match the report. Results already in the app are marked *Already saved* and unticked; test names the app hasn't seen before are marked *New test name*.
- The app remembers which file names it has imported and marks them in the summary. Importing a file twice is harmless.

[`docs/cowork-sync.md`](docs/cowork-sync.md) has ready-to-paste instructions for a Cowork task that copies the right wearable files and writes lab results files into `MEDICAL/_dashboard-inbox` in your OneDrive.

### Lab results file format
One JSON file per report. Rows use the same rules as the backup format's `labs` section.

```json
{
  "format": "health-dashboard-labs",
  "version": 1,
  "source": "01_Pathology/report-name.pdf",
  "labs": [
    { "test": "Ferritin", "value": 45, "units": "ug/L", "low": 30, "high": 300, "date": "2026-03-12", "notes": "Lab name" },
    { "test": "Urine protein", "text": "Negative", "date": "2026-03-12" }
  ]
}
```

## OneDrive sync (optional, advanced)
**Needs a Microsoft app registration.** For a personal Microsoft account this now requires an Azure account (Microsoft no longer lets personal accounts register apps without a directory), which asks for a card for identity checks. If you'd rather not, use the file pickers above instead.

With it, the app can pull files from **its own OneDrive folder**, `Apps/Health Dashboard`, so you (or a Cowork task on your PC) can drop wearable exports and lab results there instead of moving files to the phone.

- **The app can only see that one folder.** It asks Microsoft for `Files.ReadWrite.AppFolder`, which gives no access to the rest of your OneDrive.
- **Nothing is uploaded.** The app downloads new files, and after importing moves each one from `inbox` to `done` inside its folder. Your health data stays in the phone's storage, as before.
- **Wearable CSVs** (`inbox/wearables/*.csv`) import straight away with built-in or saved mappings. A file the app doesn't recognise waits in the inbox until you map it once (**Map them now**).
- **Lab results** (`inbox/labs/*.json`) are **shown to you before saving**. Untick anything that doesn't match the report. Results already in the app are marked *Already saved* and unticked; test names the app hasn't seen before are marked *New test name*.
- Sync runs when you tap **Sync** (Overview or Settings), not in the background. You'll be asked to sign in again roughly once a day, as Microsoft limits how long browser apps stay signed in.

### One-time setup (about 10 minutes, on a computer)
1. Go to **https://portal.azure.com** and sign in with the same personal Microsoft account as your OneDrive. If App registrations says you need a directory, sign up for an Azure account first.
2. Search for **App registrations** → **+ New registration**.
   - **Name:** `Health Dashboard`. This becomes the folder name, `OneDrive/Apps/Health Dashboard`.
   - **Supported account types:** *Personal Microsoft accounts only*.
   - **Redirect URI:** platform **Single-page application (SPA)**, URL `https://jljc79.github.io/H_APP-tracking/` (with the slash at the end).
   - Click **Register**.
3. On the app's **Overview** page, copy the **Application (client) ID**. It isn't a secret.
4. Under **API permissions** → **+ Add a permission** → **Microsoft Graph** → **Delegated permissions**, add **Files.ReadWrite.AppFolder** and **offline_access**, then click **Add permissions**.
5. On the phone: **Settings → OneDrive sync**, paste the ID, tap **Connect OneDrive**, sign in and accept. Then tap **Sync now** once: this creates `inbox/wearables`, `inbox/labs` and `done` in the app's folder.

The lab files use the [format above](#lab-results-file-format).

## Keeping it up to date
- **After a doctor visit:** if Cowork wrote a lab results file, Labs → **Import** → Browse → OneDrive → `MEDICAL/_dashboard-inbox/labs`, review, **Save ticked**. Otherwise Labs → **+ Visit**, choose **Repeat tests from a previous visit**, type the new values, **Save all**.
- **Wearables (weekly or monthly):** export from Samsung Health (or your app). Let Cowork copy the useful files to `MEDICAL/_dashboard-inbox/wearables`, then Wearables → Import CSV → Browse → OneDrive and select the new ones. Without it, use Wearables → Import CSV and select the new files. Saved mappings import them automatically. Overlapping days are updated, not duplicated. Delete the export from Download afterwards if you don't want copies lying around.
- **Daily:** Log → quick entry.
- **Back up regularly:** Settings → **Export backup** after each batch of changes, or at least monthly. Keep the file in a private place, such as your own Google Drive, and delete older copies you no longer need. The Settings screen shows the date of your last export.

## Development

Plain HTML, CSS and ES modules. There is no framework, build step or third-party code, and charts are hand-written SVG.

```
index.html, css/app.css      app shell, theme tokens (light/dark, WCAG AA contrast)
js/app.js                    hash router, PIN lock, service worker registration
js/db.js                     IndexedDB wrapper (stores: labs, metrics, logFields, logEntries, settings)
js/backup.js                 export, validation, import
js/csv.js                    CSV parser and column mapping
js/presets.js                built-in mappings for Samsung Health files
js/onedrive.js               OneDrive sign-in (PKCE) and app-folder Graph calls
js/chart.js                  SVG line chart with reference band, sparkline, data table
js/views/*.js                one module per screen
sw.js                        offline cache. Bump VERSION when any file changes
tools/serve.ps1              local static server (Windows, no Python/Node needed)
tools/make-icons.ps1         regenerates icons/*.png
```

Run locally:

```bash
powershell -ExecutionPolicy Bypass -File tools/serve.ps1
```

Then open http://localhost:8080. The service worker caches files aggressively. While developing, use Chrome DevTools → Application → Service workers → *Update on reload*, or bump `VERSION` in `sw.js`.

**Releasing:** bump `VERSION` in `sw.js` (otherwise installed phones keep the old cached files), commit and push to `main`. The workflow in `.github/workflows/pages.yml` deploys automatically.

### GitHub Pages setup (one time)

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. After that, every push to `main` deploys.
