# Hoick

A phone-first training log that installs to the home screen and works offline.

- **Plan** shows your programmes by name, with a tick on the ones in use; the rest wait with their results kept. One tap switches. Start a new one from scratch or from a preset such as Starting Strength or the Recommended Routine: pick the place, and swap whatever it has no equipment for.
- **Places** (home, gym, outdoors, pool — or your own) say what equipment you have where. Switch one off and what only it can do is left out.
- **Routines** are logged either set by set (weight × reps, with last time shown) or as a tick-off session (minutes, effort, notes, and how your back or another part feels if you ask for it). Sets can be added or removed as you go, exercises reordered, swapped, added or dropped (a swap, add or drop asks "Today only" or "Routine too", so the routine can follow what you actually do). A swap offers three that work the same muscles with the equipment you have, easier, similar and harder where that is known. About how long a session takes shows before you start. The bar across the top jumps between exercises. Routines handle ladders, left/right sets, supersets and complexes.
- **Programmes** hold routines that repeat every week, or lay sessions out week by week and put the next one on the Today screen. Weeks can be copied or repeated, days moved, and whole programmes duplicated. Any week can be a deload (half the sets). Pause one, switch to another and pick it up later; each keeps its results.
- **Week A and Week B** (optional): two weekly schedules that take turns every Monday, as tabs in a programme with fixed days. One tap makes this week A or B.
- **Timer** with saved, editable timers: intervals (rounds, sets of rounds, warm-up, cool-down), EMOM, AMRAP, countdown and a stopwatch, with the screen kept awake.
- **GPS tracking** for runs, walks and rides: a live map (Leaflet and OpenStreetMap), time, distance, pace and splits, with GPX import and export.
- **Passes**: keep a gym entry code one tap from Today, with a scanner for QR codes and barcodes. Both can be buttons in the bottom bar (More → Bottom bar).
- **Progress** and a **calendar** under Plan: weekly volume, records, personal bests and consistency.
- **Spreadsheet** (Review → Spreadsheet): what you did, each week's totals and every set, as an Excel file to keep or send to someone.
- **Profile** for your body weight and the equipment of any place that has not said.
- **Library** for your own notes, about 1,000 built-in exercises to filter by body part and equipment, plus "Ask Claude" buttons that copy the relevant context and open your Claude Project.

## Where your data lives

Everything is kept in the browser's storage on the device. Use Settings → Export backup to keep a copy of your own.

It also **backs itself up**, unless you turn that off. "Latest" is saved after each session and on each day you open the app; "Monthly" on the 1st, or when you next open it. Each replaces the one before. Both are kept inside the app, which undoes a mistake but not a lost phone. In Chrome and Edge you can choose a folder once, and both are also saved there as files; choosing that folder in a fresh install offers to restore them. iPhones, Safari and Firefox cannot save to a folder, so there Today reminds you once a month to save a file.

Nothing leaves the device unless you use one of these:

- **Sync** (optional, off until set up and signed in to): your log is stored on [Dexie Cloud](https://dexie.org/cloud/) so your devices can share it. A copy built with a sync address contacts that service on opening even when signed out. It sends the names of the app's tables and a random id, and none of your log.
- **GPS tracking**: the map pictures are fetched from OpenStreetMap's servers for the area you are looking at. Your route itself is not sent anywhere.
- **Video and code links** open the site they point to, when you tap them.
- **Sharing a spreadsheet** of your log sends the file to the app you pick, when you tap Share.

## Sync between a phone and a computer

Sync is built in but dormant until the app is given a database to use. One-off setup, from this folder:

1. Create the database. This emails a code to the address you give, and writes `dexie-cloud.json` and `dexie-cloud.key` (both ignored by git; the key is a secret):
   ```
   npx dexie-cloud create
   ```
2. Allow the app's addresses to use it:
   ```
   npx dexie-cloud whitelist https://<address-the-app-is-on>
   npx dexie-cloud whitelist http://localhost:5173
   ```
3. Copy `.env.example` to `.env` and set `VITE_SYNC_URL` to the database address from `dexie-cloud.json`. Commit `.env` and push, so the published app is built with it.

Then, on each device: Settings → Sync → Sign in to sync, with the same email. The first device uploads what it has; the others receive it. The free plan covers three users.

Things to know:

- A recording in progress stays on the device until you finish it.
- Signing out clears the synced log from that device (it stays in your account).
- Several people can share one sync database: each sees only their own log. Whoever runs the database could see all of them. Settings and starter timers have ids starting with `#`, which keeps each person's apart.
- Starter data uses fixed ids, so two different people should not both load the same starter file into one database.

## Limits worth knowing

- **GPS needs the screen on.** A web app is only given positions while it is open and in front, so the screen is held awake during a recording. For a run with the phone locked in a pocket, record on a watch or another app and import the GPX file.
- **Rest alarms need the screen on.** A locked phone can stop the alarm from sounding, so the app holds the screen on, dimmed to near black, while you rest.
- **Changing codes cannot be stored.** A pass that a gym's app redraws every few seconds will not work from a saved copy; a fixed code or card number will.
- **Suggested videos** were checked when added, but videos get taken down. Save your own link on an exercise to replace one.

## Develop

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # output in dist/
```

`npm run icons` regenerates the PNG icons (including the iPhone home-screen icon) from `public/icon.svg`.

Many of the small drawings in `src/icons.tsx` come from [Tabler Icons](https://tabler.io/icons) (MIT licence); the credit and licence text are in [THIRD_PARTY.md](THIRD_PARTY.md).

## Deploy

Pushing to `main` publishes to two addresses:

- **Cloudflare**, https://hoick.lowroot.workers.dev, the one to install from. Progress is in the [Cloudflare dashboard](https://dash.cloudflare.com) under **Workers & Pages**. Set up once: **Create application › From Git repository**, pick this repository, name the project `hoick`, build command `npm run build`, deploy command `npx wrangler deploy`. `wrangler.jsonc` says which folder to publish, and runs the tests first.
- **GitHub Pages**, https://dundeebarefoot.github.io/Hoick/, a second copy, through `.github/workflows/deploy.yml`.

A log belongs to the address it was made on. To move one, use Settings → Export backup on the old copy and restore it on the new one. Each address must also be allowed to use sync (above).

The build uses relative paths and hash routing, so it works under any repository name.

## Layout

- `src/db` — database schema, history queries, backup import/export
- `src/lib` — pure logic with tests: dates, timer recipes, set logging, route maths, planning, statistics, scanning
- `src/screens` — one file per screen
- `src/data` — the built-in exercises, preset programmes and suggested videos
- `src/ui.tsx`, `src/charts.tsx` — shared components and charts
- `src/timerContext.tsx`, `src/trackContext.tsx` — the running timer and the GPS recording
- `src/sync.ts`, `src/actions.ts` — sync configuration and data actions
