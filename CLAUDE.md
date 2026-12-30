# Ironlog

**What it is.** A tracker for your gym training, used on a phone, whatever your goal: strength, muscle, fitness or just
staying consistent. Open it and it tells you what to do today and how heavy, logs your sets in a tap or two, moves you
forward with correct training math, and shows what matters: wins, PRs, streaks, history, weak spots. Deloads, rest and
injuries are handled without punishing you. It starts with V and a few friends and is built to grow to many lifters:
public someday, free or paid, after the legal, privacy, consent and terms protections are in place. Clear, simple, a
little game-like; the answer first and details a tap away; few plain words. Built to a principal engineer's standard:
one account across all of a lifter's devices, a log that can never be lost, nothing hardcoded, every fix made at its
cause, tests that check real behavior, and an architecture that can scale, connect to other services and be handed to a
new engineer. Success: V trusts it at the gym, lifters keep using it and train better, and it grows without a rewrite.
(The vision, V 2026-12-13, word for word in `docs/VISION.md`: where any document disagrees, the vision wins.)

It ships as an installable web app: built from `src/` into one page, served by GitHub Pages at https://ironapp.org,
working offline, with the log on the phone and an optional account that saves it. Every pull request also publishes a
preview app at https://vqx7.github.io/ironlog-preview/ to try on the phone before merging, with accounts of its
own. Build r159, version 3.1, state schema v5.

The Claude artifact version was retired by V on 2026-09-27 (`docs/ARCHIVE.md`): never work on it or republish it.
An account is saved by its rows, the one way since 2.96. The suites' stand-in account is those rows on a real Postgres engine
(`tests/pageaccount.js`), and what saved in documents before is gone from the app (2.98) but for the step that moves an old
account to its rows.

## Where to look

- `docs/VISION.md`: what Ironlog is for, V's words. Read it first.
- `docs/STANDING.md`: V's standing rules for the work and for messages to him. Read it second, every session.
- `docs/HANDOFF.md`: where the work stands, who changes the code, what waits on V. Read it third; replace it in place at
  the end of every session. `docs/REVIEWS.md`: what outside reviews said and where each point went.
- `private/`: V's plan, his 172 items and every decision he has made, kept in his private repository `ironlog-notes`, ignored by this one's git.
  Every session, before any task, read `private/README.md` (loaded with this file, below) and `private/DECISIONS.md`. If
  the folder is missing there, stop and tell V. Nothing in it is ever copied into this repository, which is public.
- `docs/OPERATIONS.md`: the whole-project check (backups, environments, legal and privacy, monitoring, handover,
  process). Read before any task, every session; a gap is raised that day and placed in PENDING.md (V, 2026-12-21).
- This file: how work is done. Kept short (V, 2026-10-18).
- `docs/RULES.md`: the rules register, every rule the code and tests keep (data, saving, numbers, screens, words), each
  with its sources and the suites that hold it. Read the entries a change touches before making it.
- `docs/INVENTORY.md`: every section, sheet and setting a lifter meets, with keep, fix or cut; the module map is at the
  end of `ARCHITECTURE.md`. Both are written from the code by `scripts/inventory.js` and checked by `tests/hygiene.js`.
- `docs/GLOSSARY.md`: one word for one thing on screen, and the counts of breaks the wording test holds.
- `PENDING.md`: the one tracker of what is open, as one table. `OWNER.md`: the steps only V does, with the exact code
  (`tests/owner-doc.js` keeps it identical to the repo's).
- `docs/SECURITY.md`: the threats and what protects each. `docs/EVIDENCE.md`: the sources behind every number.
  `docs/ARCHIVE.md`: the history behind each rule and every closed tracker row. `tests/SUITES.md`: what each suite
  checks. `SUPABASE.md` and `FEEDBACK.md`: the account backend and problem reports. `ARCHITECTURE.md`: the layers.
- `.claude/agents/`: the briefs of the checks run at the check-ins below.

**A decision of V's is written down the day he makes it** (V, 2026-12-22), in one place: what is safe in public in
`docs/STANDING.md` or `docs/RULES.md` with its date, anything else at the end of `private/DECISIONS.md`, and an older
entry it replaces is marked there. Never only in a chat; Claude Code's own memory is off (`.claude/settings.json`), so
nothing is kept in a second place.

@private/README.md

## How work is done

1. One release is one pull request, on a branch named after the build it carries. GitHub runs every suite in Chromium
   and in WebKit (the engine of every iPhone browser), the rows' SQL on Postgres (`sqltwo`), the account code on the
   Supabase test project (`supabase`, OWNER.md G1) and the check that no test was removed or loosened without a reason
   (`trust`, 2.92), and publishes the preview. That run is the gate: every job green on the exact head commit, read
   from GitHub's API. Locally, before every push that changes the code: `npx tsc --noEmit -p .`, `npm run join:check`,
   `node tests/hygiene.js` and every suite the change touches, each once, on the packaged copy lifters get
   (`npm run build`, then `IRONLOG_BUILT=1 IRONLOG_FILE=dist/index.html node tests/<suite>.js`; V, 2026-12-27: `tests/run.js`
   lists the few that need the source page). The full `npm test` is not required there (V, 2026-12-23).
2. A change a lifter can see gets a test that fails without it, written before the fix, and run on the build before it
   (`node tests/<suite>.js baselines/rN.html`) to show that it fails there.
3. Passing suites say behavior did not change, not that it is right. Check a number that moves against what a
   knowledgeable lifter expects. A number shown in two places is one function, and `tests/coherence.js` checks that
   screens showing one quantity agree; `tests/personas.js` drives lifters by persona through the screens and checks
   them against the rules. A release that moves or changes a number or a screen extends them.
4. A test is never deleted, and an assertion never loosened, to make it pass. The `trust` job fails a pull request that
   removes a suite or a check, changes what a check asserts, or takes a suite out of the run, unless PENDING.md's table
   "Checks changed or removed" names it with the reason (`scripts/testtrust.js`; a ceiling lowered or a floor raised
   needs none). Mutation testing (`scripts/mutate.js`, weekly) shows which rules of the core no check holds.
5. A release may stack on the one before (its pull request on the other's branch). Each release is right the first
   time. **V merges it himself, when he chooses; Claude merges nothing** (V, 2026-12-23), and tells him once its own run is
   green on its head and its preview looks right. The stack's walkthrough still runs at its end. At most two release pull requests are open,
   and none stays green for more than three days without being merged or closed (`scripts/operations.js` fails the
   day's check otherwise). Main tags each release it publishes (`v2.95.1`) and `CHANGELOG.md` says what it changed.
6. Storage and sync keep the highest bar, because a lost log cannot be rebuilt. Ironlog is built for many lifters, each
   with one account across their devices: a fault a lifter can reach by ordinary use of the app, on one phone or on
   their own phones and tabs, is fixed at its cause in the release that finds it. A case no lifter reaches that way
   (phones several builds apart, three phones on one workout) is written down in PENDING.md with its reproduction, not
   patched; the old saving method's removal (Stack 2) takes most of them away.
7. One simple rule over special cases: add a rule only when a lifter would notice it missing (V, 2026-10-18).
8. The proper thing is done the first time (V, 2026-10-17): a type rather than a cast, one source for a value, a test
   for a new rule, documents kept true. Nothing that works for a lifter is weakened for the sake of the code.
9. Report what was verified and how, and what was not checked. Never report a problem that does not exist.
10. PENDING.md is the one list of what is open: one table, each row what, its status, its release and its owner, with
    its evidence. A row is OPEN (found and verified), FIXED (only with the commit and the test that fails before it and
    passes after), NOT REPRODUCED (rerun and it did not happen; the output is the evidence, and V is told), NOT A PROBLEM
    (correct by a written rule or V's ruling, cited), DECISION PENDING (V's, the question quoted, with a
    recommendation), DEFERRED (only on V's word, dated) or NEW (found while building, added with its reproduction the
    moment it is found and reported to V in the same message; never fixed without a reproduction, never folded silently
    into scope). No row is deleted or merged into another; a closed row is listed for V and then moves, word for word,
    to docs/ARCHIVE.md, where it stays readable and comes back as OPEN if it turns out missed or wrongly closed (V,
    2026-11-10, CA-5). Every session ends with the tracker, docs/HANDOFF.md and `private/DECISIONS.md` updated, so nothing
    lives only in a chat.
11. Finishing a release that changes saving (V, 2026-11-29): a finding is fixed in it only where it is in the rows
    (their deciding, the move, a phone crossing over), the release does worse than the live app on the
    same actions, or one phone, or two tabs by taps a person can make, reaches it. Anything else is a known limit,
    written in PENDING.md with its reproduction. At most two rounds of fix and recheck, the recheck by someone who did
    not write the fix, once, at the end; a third round stops, and V gets one page: the fault, why two fixes failed, the
    options.

## Check-ins (V, 2026-12-20; they replace the review a stack)

Evidence-based, scoped to what changed, never a hunt for problems.

| When | What | Who |
|---|---|---|
| Every session, before any task | `docs/OPERATIONS.md`, line by line; a gap raised to V that day | The chat running Ironlog |
| Every release | Every test, the wording and cross-screen checks, and a claims check on the message to V | Machines, claims check |
| A release on the preview | One short message: what changed, pictures, a five-minute optional try for V | Housekeeper |
| End of each stack | A lifter walkthrough of only the journeys that stack changed, on the preview at phone size | Lifter test, design lead |
| Every day, on main | The live site, the last backup, the database ping, `docs/OPERATIONS.md`'s date, the pull request rules; the week's scorecard (`scripts/operations.js`; a failure emails V) | Machines |
| Twice: after Stack 3, and after Stack 5 | A whole-app walkthrough of every core journey (first run, a full workout, a past workout, an edit, Stats, a break) | Lifter test |
| The saving stack | Rule 11's one recheck by someone who didn't write it | A separate agent |

What keeps a check-in honest:
- A finding counts only with steps that reproduce it on that build, a screenshot or a failing test, and the lifter it
  reaches. What can't be reproduced is dropped, not reported.
- Each finding says whether the live app does the same. Only what loses data, shows a wrong number or blocks a workout
  stops a merge; the rest is written down and placed.
- "Clean" is a valid result, said with what was covered.

The briefs, in `.claude/agents/`: `claims-check` (before any message that says done, fixed, passing, merged or ready),
`design-lead` (draws each screen before it is built; checks the renders against the drawing at a stack's end),
`lifter-test` (the walkthroughs above), `security-privacy` (when sign-in, saving, the SQL, uploads or problem reports
change, and before anyone new is invited, with `docs/OPERATIONS.md` whatever changed) and `housekeeper` (every release:
the documents, `docs/OPERATIONS.md` rechecked and dated, the tracker, the one message to V). Each runs fresh, given its brief and the branch, and edits no code.

## What is in this repo

- `src/app/`: the typed modules (TypeScript). `config.ts` is the one place for the app's name, the versions
  (`DISPLAY_VERSION`, `APP_VERSION`), the site address, the library versions and the outside addresses. `store.ts`
  owns the shared state (`state`, `ui`, `cloud`, `acct`); the log is replaced only through `setState`.
  The engine and the analytics are functions of a model (`model.ts`): each takes `M` (the log, the date the engine
  reads as today, the caches) as its first parameter and its name ends in `In` (`suggestIn`, `IDXIn`, `coachIn`).
  `live.ts` holds the one model the app runs on (`LIVE`) and the adapters through which the screens call
  those functions by their old names (`export const suggest = live(suggestIn);`). What the app asks of a lift is numbers
  with their reason (`Ask`, engine.ts), worded once, last (`askwords.ts`, 2.97); what a row shows in gray is `rowask.ts`. Storage and sync are typed since
  r56: `normalize.ts` (the log as every build reads it), `machines.ts` (the one writer of a machine's name, and how
  two copies read one the app kept), `storage.ts` (the keys, where the save stands (`device`),
  the error log (`log`), Undo's steps, a log kept aside for another account, in IndexedDB as Undo's copies are) and
  `logstore.ts` (where the log is kept on the phone, 2.85: the database, a document an entry, and the write-ahead copy in
  localStorage), `sync.ts` (every write of the log, the one step that syncs, another tab, the account question), with the parts below
  it that the account's rows share: `save.ts` (the save on the phone), `syncnotes.ts` (the sync notes), `edits.ts` (the
  lifter's edits noted), `twoplaces.ts` (one workout open on two phones), `firstjoin.ts` (a first sign-in's join) and
  `gate.ts` (the one lock and gate every step of account work passes, 2.91), and the account's rows, the one way it is
  saved since 2.96 (`rowsmove.ts` settles that and moves an older account once, `rowsync.ts` syncs, `rowsrule.ts` decides);
  they reach the screens only through `fx` in `store.ts`, which `main.ts`
  fills at start (`render`, `toast`, `ask`, `confirm`, the session's effects a moved screen calls, and, for `act`, hiding a toast's Undo once a later change is made, r64), and run
  nothing on import (`storageStart()`, `syncStart()`). The screens move here from r57 (phase 5): `view.ts` (the
  host that draws every tab into `#view`, and the parts the moved screens share), `act.ts` (the one way to change
  the log), `history.ts`, `settings.ts`, `plan.ts` and `stats.ts` (its charts in `graphs.ts`, r58), `today.ts` with `week.ts`, `map.ts` and
  `calendar.ts` (r59; three.js loads by address in `outside.ts` alone), the session screen (r60): `workout.ts` (the
  screen, its taps and fields), `worksets.ts` (a set and what a tick changes), `workfinish.ts` (Finish, save, the
  recap), `workdrag.ts` and `workstate.ts` (what they change between draws, as `W`), with `update.ts` (the update
  bar), `display.ts` and `env.ts` for what more than one screen reads, and the sheets (r62): `sheets.ts` (the layer every
  sheet is drawn into: a sheet opened is drawn fresh, the open one drawn again is updated in place) with `sheetsmisc.ts`,
  `sheetslift.ts`, `sheetsplan.ts`, `sheetsexercise.ts`, `sheetspicker.ts` and `sheetsapp.ts`; Pick for me, Swap's
  closest matches, Limited equipment and Short on time are functions of the model in `pick.ts`. The rest moved in
  r63: the page (`page.ts`: the draw, the sheets opened, closed and drawn by kind, Back, the save state, the theme),
  `modals.ts` (one type for every sheet), `toast.ts`, `timer.ts` (the rest timer, the screen kept on), `tips.ts`,
  the account flow (`account.ts`, its sheets in `sheetsaccount.ts`), problem reports (`report.ts`), import
  (`importflow.ts`, `sheetsimport.ts`), the demo (`demo.ts`), every tap by data-act (`actsapp.ts`, `actsroutine.ts`,
  `actspick.ts`, `actsstart.ts`, `actslift.ts`), `screens.ts` (every tab's draw, the sections' drags, the table of
  sheets), `events.ts` (the listeners and the one table of actions) and `main.ts`, the bundle's entry: the only
  module that runs anything as it is imported, it starts the page in its order and fills `window.__ironlog`. A
  change made inside another change is part of it (`act`, r60): one Undo step and one save.
  3.0 (r158) drew every screen again as one app, and its modules are: the first pages (`firstpage.ts`, with `region.ts` for
  the unit a new install starts in) and a start that fails (`startfail.ts`, `fileout.ts`); Today's card and its one message
  at a time (`todaycard.ts`, `notices.ts`; what is due and what each day was is `due.ts`), the body (`body.ts`) and a day's
  sheets, Change among them (`sheetsday.ts`); in a workout the strip over the open lift (`workstrip.ts`), the "Workout" menu
  (`workmenu.ts`), partials and two sides (`setextras.ts`), "Complete Workout" (`finishsheet.ts`) and the recap (`recap.ts`);
  a lift's page and a muscle's (`liftpage.ts`, `liftview.ts`, `liftload.ts`, `musclepage.ts`); Stats by section
  (`statsrecords.ts`, `statsmuscles.ts`, `statsweeks.ts`, `statsbody.ts`, the coach's one change in `change.ts`, weekly sets
  drawn in `volume.ts`); Rewards (`rewards.ts` counts them from the log, `rewardspage.ts` draws them); Plan's days (`days.ts`)
  and the library (`sheetslibrary.ts`); Settings as a search and seven pages (`setrows.ts`, one setting one row, with
  `settraining.ts`, `setgym.ts` and `setdata.ts`), "Edit Sections" (`editsections.ts`) and "What's New" (`news.ts`).
  3.1 (r159) added `pagedrag.ts` (the one drag of things taller than the screen: a workout's lifts, a tab's sections, Plan's days) and
  `folds.ts` (which sections this phone left open).
- `src/01-head.html`, `src/02-style.css`, `src/03-body.html`, `src/99-tail.html`: the page head, styles, markup and
  close.
- `index.html`: the whole app, built from `src/` by `npm run join` (`scripts/join.js`) and committed, because the
  build and every test use this one file. Never edit it by hand; read the source in `src/`.
- `tests/`: Playwright suites that drive the real page. `tests/h.js` is the harness (serves the libraries from
  `node_modules`, blocks every other network call, fakes the clock, seeds storage, injects a mock cloud, waits for the
  app's start after each navigation, gives every page `__stored()`, the log as stored, and checks each change the app names
  as touching the workout alone against the whole log, a miss failing the suite);
  `IRONLOG_BROWSER=webkit` runs a suite in WebKit. `tests/run.js` runs them all.
- `scripts/build.js`: writes the app to `dist/`, and the preview (`--preview`) to `dist-preview/`, with the fonts,
  libraries, manifest, icons, service worker and Content Security Policy. `scripts/markup.js` reads a page's scripts,
  comments and their hashes for it, `join.js`, `copy.js` and the tests. `scripts/icons.py` draws the icons.
- `scripts/cloud-supabase.js` and `supabase.config.json`: accounts and sync for the installed app (the publishable
  key is public; row level security protects the data). The preview uses the test project instead, in a schema of its
  own made from the same SQL (`scripts/preview-sql.js`), and does not build with the live project's settings. The secret key never goes in this repo.
- `supabase/functions/delete-account/index.ts` and `supabase/functions/feedback-to-issue/index.ts`: the server
  functions for Delete my account and problem reports. `.github/workflows/publish.yml` tests, publishes and tags;
  `.github/workflows/keepalive.yml` pings the free project daily; the nightly backup is V's
  private repository's to run, since 2026-12-22 (NEW-345), from `scripts/private-backup.yml` (`scripts/backup.js` at
  one exact commit), and no secret of its is ever in this one; `operations.yml` runs the daily operations check and scorecard (`scripts/operations.js`).
  `CHANGELOG.md` says what each release changed.
- `baselines/`: every published build since r11, with `baselines/SHA256SUMS`. `tests/migration.js` saves data with
  each and loads it into the current build. Never delete them. After publishing, copy the build it replaced here
  and add it to `tests/migration.js`.

## Commands

```
npm install
npm run setup          # Chromium for Playwright (once)
npm run setup:webkit   # WebKit for Playwright (once)
npm run join           # builds index.html from src/ (after any edit in src/); npm run join:check compares
npm test               # every suite once, on dist/ but for the few that need the source page; must end "All suites passed"
npm run test:webkit    # every suite in WebKit; add -- --shard 1/4 or -- --jobs 1
npm run build          # writes dist/ only
```

One suite: `node tests/<name>.js`, or `IRONLOG_BROWSER=webkit node tests/<name>.js`. Each prints `ok` and `FAIL`
lines, then `ALL PASS` (the fuzz suite prints `fuzz clean`). Type check: `npx tsc --noEmit -p .`.

## Releasing

- Bump `APP_VERSION` in `src/app/config.ts` for every published build, and `DISPLAY_VERSION` with it (the minor
  number up one per release, the major for a large change, a third number for a small release put in before the
  next minor one: 2.77.1, V, 2026-11-21); `STATE_VERSION` only when the stored shape changes.
  The build named at the top of this file is the one in config (`tests/hygiene.js` checks).
- Work on a branch named after the build it carries (`r80` for build r80; V, 2026-11-07: branches named a build ahead of their own read as a skipped build), and open a pull request. `.github/workflows/publish.yml` runs every suite in Chromium and in
  WebKit and, if they pass, publishes the preview to its own repository, `ironlog-preview` (one slot: the latest pull
  request wins). A merge into `main` runs them again, and a site that differs from the live one waits for V to press
  **Review deployments** > **Approve and deploy** on the run (V, 2026-12-21, NEW-390). GitHub Pages then takes it from
  that run, through the `github-pages` environment, which lets only `main` in; no branch holds the site (NEW-389), and
  the laptop's token can't change a workflow; the cloud's can since 2026-12-26, and never does (NEW-395). A run waiting for him holds the next one back, so an urgent
  revert needs him to press **Reject** on it first. Its `live` job passes once
  ironapp.org itself answers with the build. Open apps show "Update ready" with Update (r60; "New version ready" with
  Reload before) the next time they come to the foreground.
- `main` is protected (a pull request and the `test` check, which waits on every other job). V merges each
  release, in order (rule 5). On main, a merge whose files are
  byte for byte its pull request head's, whose run passed every job, is built and published without running the
  suites again; anything else runs every job (`scripts/tested.js`; V, 2026-12-21, NEW-271). Nothing is
  published that its own files' run did not pass. Check GitHub before saying whether a pull request is merged. After a merge, the next stacked
  pull request is pointed at `main`.
- The update bot's weekly pull requests (`.github/dependabot.yml`) run every suite and publish no preview. Their
  change is made again on the next release's branch, which then carries it, and the bot's pull request is closed. Before
  the push, every suite that uses the package runs here (for supabase-js, the account suites).
- A check that fails on GitHub writes each failing line as an annotation, readable without a sign-in:
  `/repos/vqx7/Ironlog/check-runs/<job id>/annotations`. The laptop's token can't read check runs: there, read the run's
  jobs (`gh api "repos/vqx7/Ironlog/actions/runs?head_sha=<sha>"`, then its `/jobs`) and `gh run view --job <id> --log-failed`. A suite stopped for time (twice what it last took on GitHub, 15 minutes at least; `tests/times.json`) says so, with the
  last check it passed; teardown goes through `settle` (`tests/h.js`), which names a step that stalls.
- Nothing is published by hand. If the workflow can't run, the live site stays as it is, and installed apps open from
  their own copy. A bad release is taken back by a pull request that reverts it.
- A suite holds the build under test to its rules. An old build is opened only to show a new test fails on it (the build
  before), to load its saves (`tests/migration.js`, `tests/wayback.js`, `tests/mixed.js`), or where V's ruling names an old
  build's look (`tests/r70.js` section 5, r69's compact rest pill; `tests/r66b.js` section 5, r65.2's buttons;
  `tests/r33.js` part 1a2, r32.1's At a glance). A deliberate change never adds an exclusion to a comparison: the
  comparisons that had them were retired or replaced by rule checks in 2.40 (CL-3; docs/ARCHIVE.md lists each).
