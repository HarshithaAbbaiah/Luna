# Luna – Personal Period Tracker

Luna is a calm, private menstrual cycle tracker. It runs as an installable Progressive Web App, works fully offline, and keeps all of your data on your own device.

- **No accounts, no servers, no analytics, no ads.** Health data lives only in your browser's IndexedDB.
- **Learns your cycle.** Luna never assumes a 28-day cycle. Every estimate comes from your recorded history and is labelled as an estimate.
- **Free to run.** No paid APIs or services. Host the static build anywhere (GitHub Pages, Netlify, or any static file server).

## Features

| Area | What it does |
|---|---|
| **Home** | Cycle day, current phase, next period estimate (with a likely range when your cycles vary), days remaining, estimated ovulation, fertile window, average cycle and period length, and one-tap "Period started / ended today". |
| **Calendar** | Month view with recorded periods, predicted periods (dashed), estimated fertile window and ovulation. Tap any day to start or end a period, edit an entry, or open that day's log. Full period history with edit and delete. |
| **Daily Log** | Flow (spotting, light, medium, heavy), symptoms, mood, energy (1–5), sleep quality (1–5) and notes for any past day. |
| **Insights** | Average cycle and period length, regularity rating, cycle-length and period-duration charts, symptom and mood frequency, cycle history and monthly statistics. |
| **Reminders** | Optional reminders for an upcoming period, the start of the fertile window, and a daily log. A discreet mode hides cycle details on the lock screen. |
| **Privacy** | Optional 4–6 digit PIN lock (stored as a salted PBKDF2 hash) with auto-lock and brute-force delay. JSON backup and restore, CSV export, and "delete all data". |
| **Demo mode** | Realistic sample data kept in a **separate** database, so it can never mix with your real entries. |

## Getting started

Requires Node.js 20.19+ (see `.nvmrc`). Every dependency is installed locally in this folder.

```bash
npm install        # install dependencies into ./node_modules
npm run dev        # start the dev server
npm test           # run the calculation test suite
npm run build      # type-check and produce the production build in ./dist
npm run preview    # serve the production build (service worker and offline enabled)
```

The service worker (offline support, install prompt and background reminders) is only active in the production build. Use `npm run build && npm run preview` to try installing the app.

### Installing as an app
- **Android (Chrome):** open the site, then choose menu → *Install app*, or use the **Install app** button in Settings.
- **Desktop (Chrome or Edge):** click the install icon in the address bar, or use Settings → *Install app*.
- **iPhone (Safari):** tap Share → *Add to Home Screen*.

The build uses relative paths, so it works from any sub-path.

### Deploying to GitHub Pages
`.github/workflows/deploy.yml` tests, builds and publishes the app every time `main` is pushed. It can also be run by hand from the **Actions** tab. Before the first deploy, set **Settings → Pages → Source** to **GitHub Actions** (a one-time step). The site is then served at `https://<user>.github.io/<repo>/`, over HTTPS, which the PWA needs.

## How estimates work

All of this logic lives in `src/lib/cycle.ts` and is covered by unit tests.

- **Cycle length** is the number of days between two consecutive period starts. Cycles outside 15–90 days (usually a missed log) stay in your history but are left out of averages.
- **Next period** = last start + the average of your most recent 6 valid cycles. If you have no full cycle yet, Luna only predicts when you've entered a typical cycle length in Settings; otherwise it asks for one more period.
- **Likely range** is ± one standard deviation of your recent cycles, shown once 3 or more cycles exist.
- **Ovulation** = next period − luteal phase length (14 days by default, adjustable from 9 to 18). The **fertile window** runs from 5 days before ovulation to 1 day after.
- **Regularity** is based on the spread between your shortest and longest recent cycles: up to 7 days is regular, 8–20 somewhat irregular, and more than 20 irregular. It needs 3 cycles.
- **Late periods**: if the estimated date passes, Luna shows how many days late you are and re-anchors upcoming estimates. If no period has been logged for a long time, it stops predicting and asks you to update.
- All date maths uses whole calendar days, so month and year boundaries, leap years and daylight-saving changes are handled correctly.

> Luna is for personal awareness only. It is not a medical device and must not be used as contraception.

## Reminders

Luna has no server, so it can't send push messages. Instead, when your data changes it stores a small reminder schedule locally. Due reminders are shown:
1. when you open or return to the app, and
2. in the background, on installed apps whose browser supports Periodic Background Sync (for example Chrome on Android). Browsers decide how often this runs, so timing is approximate.

## Privacy and security

- Data is stored only in IndexedDB on your device. Production builds ship a strict Content-Security-Policy (`connect-src 'self'`), so the app can't send data to any other origin.
- Fonts are bundled locally, so there are no Google Fonts or CDN requests.
- The PIN locks the app screen. It does not encrypt the browser database, so keep your device itself locked too. A forgotten PIN can't be recovered; the only way back in is to erase Luna's data.
- Exported backups contain your health data, so store them somewhere private.

## Project structure

```
src/
  lib/          pure logic: dates, cycle engine, validation, PIN hashing, reminders, insights, export (+ tests)
  db/           IndexedDB repository (real + separate demo database)
  state/        React data context, hash router, install-prompt hook
  components/   reusable UI: buttons, cards, modal, toggles, chips, PIN pad, cycle ring, period editor
  pages/        Home, Calendar, Daily Log, Insights, Settings, Lock screen
  sw.ts         service worker: precaching, offline navigation, background reminders
scripts/        icon generator (pure Node, no dependencies)
public/         icons and favicon
```

## Tech

React 19, TypeScript, Vite, Tailwind CSS 4, IndexedDB (`idb`), Recharts, `vite-plugin-pwa` (Workbox) and Vitest.
