# Ironlog

A gym tracker for the phone. It says what to do today and how heavy, saves your sets in a tap or two, and shows what
matters: PRs, streaks, history, weak spots. Live at https://ironapp.org, works offline, installs to the home screen, with
an optional account that keeps the log across a lifter's devices. What it is for: `docs/VISION.md`.

## Start here

This page is for an engineer new to the code: an hour to run it and change something, a day to know your way around.

```
npm install
npm run setup            # Chromium for the tests, once
npm run setup:webkit     # WebKit, the engine of every iPhone browser, once
npm run join             # src/ into index.html, after any edit
npm run build            # the installable app, into dist/
node tests/nextload.js   # one suite; npm test runs them all
```

Open `index.html` in a browser: that one file is the whole app, no server needed. "Look Around with Sample Data First" fills it.

**Your first change.** Find a sentence on "Today" in `src/app/today.ts`, change it, `npm run join`, reload. Never edit
`index.html` by hand: it is built from `src/`.

## How it is put together

TypeScript modules in `src/app/`, bundled into one page. Each layer reads only the ones under it (`ARCHITECTURE.md` lists
every module with a line on what it does; `tests/hygiene.js` fails if a layer is crossed).

| Layer | What it holds | Read first |
|---|---|---|
| Records | What a workout, a lift, a routine and a setting are | `types.ts`, `normalize.ts` (every log goes through it at load) |
| The core | What the log says: how a set counts, records, trends | `logindex.ts`, `judge.ts`, `prs.ts`, `trend.ts` |
| The engine | What to do next: the next load and reps, a workout's changes | `engine.ts` (`suggestIn`), `nextload.ts` |
| The analytics | How it is going: weeks, streaks, targets, the coach | `weeks.ts`, `targets.ts`, `coach.ts` |
| Saving | The phone's database, the account, two devices | `save.ts`, `logstore.ts`, `rowsync.ts` |
| Screens | One module a screen, lit-html templates, every tap in one table | `today.ts`, `workout.ts`, `events.ts` |

Three ideas carry most of it:

1. **The log is changed in one place.** `act()` (`act.ts`) takes a change, saves it, and makes it one step of "Undo".
2. **The math is pure.** The core, the engine and the analytics take a model `M` (the log, today's date, caches) and
   return numbers with their reason; the words are put on last (`askwords.ts`). So any answer can be tested without a screen.
3. **A number has one source.** Two screens that show it call the same function, and `tests/coherence.js` checks they agree.

## Before you change something

- The rule it follows is in `docs/RULES.md`, with the tests that hold it. The studies and rules of thumb behind each number
  are in `docs/EVIDENCE.md`, said for what they are.
- A change a lifter can see starts with a test that fails without it. The suites drive the real page in a browser;
  `tests/SUITES.md` says what each checks, `tests/h.js` is what they share.
- What changes how a log is stored needs `normalize()`, a migration if the meaning changes, and cases in
  `tests/migration.js`, which opens a log saved by every build ever published (`baselines/`). A lost log can't be rebuilt.
- `CLAUDE.md` has the rules for how work is done here, by people and by AI alike.

## Shipping

A pull request runs every suite in Chromium and WebKit, the account's SQL on Postgres and the account code on a test
project, then publishes a preview with a log of its own at https://vqx7.github.io/ironlog-preview/. The owner merges it, and
approves the run on `main` that publishes the live site (`.github/workflows/publish.yml`). A bad release is taken back by a
pull request that reverts it. Backups, monitoring and what to do when something breaks: `docs/OPERATIONS.md`.

## Where things are

| | |
|---|---|
| What is open, and why | `PENDING.md` |
| Where the work stands today | `docs/HANDOFF.md` |
| What each release changed | `CHANGELOG.md`; before 2.95, `docs/ARCHIVE.md` |
| Every screen, sheet and setting | `docs/INVENTORY.md` |
| Accounts and the database | `SUPABASE.md`, `docs/SECURITY.md` |
| Problem reports from the app | `FEEDBACK.md` |
| Steps only the owner takes | `OWNER.md` |

© 2026 VS. All rights reserved.
