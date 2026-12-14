# Ironlog

A hypertrophy and strength tracker for one lifter, V, used on a phone at the gym. It ships as a standalone
installable web app: built from `src/` into one page, served by GitHub Pages at https://ironapp.org, working
offline, with the log on the phone and an optional account that syncs it. Every pull request also publishes a
preview app at https://ironapp.org/preview/ to try on the phone before merging. Build r140, version 2.91, state schema v5.

The Claude artifact version was retired by V on 2026-09-27 (`OWNER.md` Done): never work on it or republish it.
`cloudProvider()` still takes Claude's db when `window.claude` exists, because the sync suites use it as their
stand-in cloud.

## Where to look

- This file: the rules in force. Read it first; it is kept short on purpose (V, 2026-10-18).
- `docs/ARCHIVE.md`: the code map and the history behind each rule (which bug or ruling made it, where it lives).
  Search it for a function, setting or release name when you need the reason for something. It is not a rule book.
- `docs/EVIDENCE.md`: the sources behind every number, and which numbers are conventions.
- `docs/SECURITY.md`: the threats, what protects each now (file and test), and what is tracked for later (r66, 378).
- `ARCHITECTURE.md`: the module layers `tests/hygiene.js` reads, the counts of casts it holds, and how the legacy
  script moved into typed modules (r49 to r63). Read it when moving code or changing what a module imports.
- `PENDING.md`: what is open; an item is built when V says go. `OWNER.md`: the steps only V does, with the exact
  code (`tests/owner-doc.js` keeps it identical to the repo's). `tests/SUITES.md`: what each suite checks.
  `FEEDBACK.md` and `SUPABASE.md`: problem reports and the account backend.

## How work is done (V, 2026-10-18; PENDING 316)

1. One release is one pull request. GitHub runs every suite in Chromium and in WebKit (the engine of every iPhone
   browser) and publishes the preview; Claude merges once it is green (V, 2026-12-13, rule 5). That run is the
   gate (V, 2026-11-02): every job green on the exact head commit, read from GitHub's API: the four shards in
   Chromium, the four in WebKit, since 2.78 the rows' SQL on a Postgres server (`sqltwo`, twice) and, since 2.79, the
   app's own account code on a Supabase test project (`supabase`, OWNER.md G1). It runs the list
   `npm test` runs (`tests/run.js --shard`), so the full local run is not repeated; locally, `npx tsc --noEmit -p .`,
   `npm run join:check`, `tests/hygiene.js` and every suite a change touches.
2. A change a lifter can see gets a test that fails without it, written before the fix, and run on the build
   before it (`node tests/<suite>.js baselines/rN.html`) to show that it fails there.
3. Passing suites say behaviour did not change, not that it is right. Check a number that moves against what a
   knowledgeable lifter expects. A number shown in two places is one function, and `tests/coherence.js` checks
   that screens showing one quantity agree: extend it when a release adds or moves a number a lifter reads.
   `tests/personas.js` drives lifters by persona through the screens by taps and typing and checks them against the
   rules, not the build before (V, 2026-10-25): a release that moves or changes a screen extends it.
4. Every line of the app is in the typed modules since r63, when the last of the legacy script moved and it was
   deleted (`ARCHITECTURE.md` records how it moved, phase by phase from r49). A fix keeps the rules of the modules
   (Invariants, Modules) and comes with its failing test first.
5. Releases are stacked (each pull request on the one before), so the preview carries the whole stack and V tries
   it once; Claude merges them in order once every job on each head is green (V, 2026-12-13: "I am not going to
   manually merge... Just do it correctly for me"). No review a stack (V, 2026-12-13: "no reviews, just do the job perfectly"):
   the work is right the first time, and one review at the end looks at the app as lifters use it, real-world cases
   driven through the screens, never backend cases no lifter reaches. What it confirms is fixed with a test; the rest
   is recorded in `PENDING.md`.
6. Storage and sync keep the highest bar, because a lost log cannot be rebuilt (Invariants, Data and Sync). The app has a
   handful of users, each updating to the current build (V, 2026-10-24): devices several builds apart, three phones on
   one workout and similar cases are deferred, not ruled out, and stay tracked in `PENDING.md` (337) until users or V
   bring them back; one phone, one account and two tabs keep the bar.
7. One simple rule over special cases: add a rule only when a lifter would notice it missing (V, 2026-10-18:
   "I dont want to add random complex rules if they are not necessarily going to aid things").
8. The proper thing is done the first time (V, 2026-10-17): a type rather than a cast, one source for a value, a
   test for a new rule, documents kept true. Nothing that works for a lifter is weakened for the sake of the code.
9. Report what was verified and how, and what was not checked. Never report a problem that does not exist.
10. The tracker at the top of `PENDING.md` is the one list of what is open (V, 2026-10-27, from the r63 audit): a
    row for every audit finding and every PENDING item placed in a release, with its release, status and evidence.
    A row is OPEN (found and verified), FIXED (only with the commit and the test that fails before it and passes
    after), NOT REPRODUCED (rerun and it did not happen; the output is the evidence, and V is told), NOT A PROBLEM
    (correct by a written rule or V's ruling, cited), DECISION PENDING (V's, the question quoted), DEFERRED (only on
    V's word, dated) or NEW (found while building, added with its reproduction the moment it is found and reported
    to V in the same message; never fixed without a reproduction, never folded silently into scope). No row is
    deleted or merged into another; a row closed in a merged release may move, word for word, to docs/ARCHIVE.md, where it stays
    readable and goes back here as OPEN if it turns out missed or wrongly closed (V, 2026-11-10, CA-5). A message to V about progress names rows by ID, and every session ends with the
    tracker and the project's ledger updated, so nothing lives only in a chat.
11. Finishing a release that changes saving (V, 2026-11-29): a finding is fixed in it only where it is in the rows
    (their deciding, the switch, a phone crossing over, Switch back), the release does worse than the live app on the
    same actions, or one phone, or two tabs by taps a person can make, reaches it. Anything else is a known limit of
    the documents, written in `PENDING.md` with its reproduction and not patched: the rows are its fix. At most two
    rounds of fix and recheck, the recheck by someone who did not write the fix, once, at the end; a third round
    stops, and V gets one page: the fault, why two fixes failed, the options.

## What is in this repo

- `src/app/`: the typed modules (TypeScript). `config.ts` is the one place for the app's name, the versions
  (`DISPLAY_VERSION`, `APP_VERSION`), the site address, the library versions and the outside addresses. `store.ts`
  owns the shared state (`state`, `ui`, `cloud`, `acct`); the log is replaced only through `setState`.
  The engine and the analytics are functions of a model (`model.ts`): each takes `M` (the log, the date the engine
  reads as today, the caches) as its first parameter and its name ends in `In` (`suggestIn`, `IDXIn`, `coachIn`).
  `live.ts` holds the one model the app runs on (`LIVE`) and the adapters through which the screens call
  those functions by their old names (`export const suggest = live(suggestIn);`). Storage and sync are typed since
  r56: `normalize.ts` (the log as every build reads it), `machines.ts` (the one writer of a machine's name, and how
  two copies read one the app kept), `storage.ts` (the keys, where the save stands (`device`),
  the error log (`log`), Undo's steps, a log kept aside for another account, in IndexedDB as Undo's copies are) and
  `logstore.ts` (where the log is kept on the phone, 2.85: the database, a document an entry, and the write-ahead copy in
  localStorage), `sync.ts` (every write of the log, the account's documents, another tab, the account question), with the parts below
  it that the account's rows share: `save.ts` (the save on the phone), `syncnotes.ts` (the sync notes), `edits.ts` (the
  lifter's edits noted), `twoplaces.ts` (one workout open on two phones), `firstjoin.ts` (a first sign-in's join) and
  `gate.ts` (the one lock and gate every step of account work passes, 2.91);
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
  libraries, manifest, icons, service worker and Content Security Policy. `scripts/icons.py` draws the icons.
- `scripts/cloud-supabase.js` and `supabase.config.json`: accounts and sync for the installed app (the publishable
  key is public; row level security protects the data). The secret key never goes in this repo.
- `supabase/functions/delete-account/index.ts` and `supabase/functions/feedback-to-issue/index.ts`: the server
  functions for Delete my account and problem reports. `.github/workflows/publish.yml` tests and publishes;
  `.github/workflows/keepalive.yml` pings the free project daily.
- `baselines/`: every published build since r11, with `baselines/SHA256SUMS`. `tests/migration.js` saves data with
  each and loads it into the current build. Never delete them. After publishing, copy the build it replaced here
  and add it to `tests/migration.js`.

## Commands

```
npm install
npm run setup          # Chromium for Playwright (once)
npm run setup:webkit   # WebKit for Playwright (once)
npm run join           # builds index.html from src/ (after any edit in src/); npm run join:check compares
npm test               # every suite, then the lifter-facing ones on dist/; must end "All suites passed"
npm run test:webkit    # every suite in WebKit; add -- --shard 1/4 or -- --jobs 1
npm run build          # writes dist/ only
```

One suite: `node tests/<name>.js`, or `IRONLOG_BROWSER=webkit node tests/<name>.js`. Each prints `ok` and `FAIL`
lines, then `ALL PASS` (the fuzz suite prints `fuzz clean`). Type check: `npx tsc --noEmit -p .`.

## Invariants (never break these; each was a ruling or a bug, and `docs/ARCHIVE.md` says which)

- **Data:** never lose or overwrite what the lifter typed: loads, reps, targets, settings. A saved set never has an
  empty load. What is stored is always RIR. Every load is kept in exact kilograms with the unit it was entered in
  (a set's `u`; a lift's `incU`, `maxLoadU`, `barU`, `goalU`; the bar's `barU` in settings), and every screen quotes it
  as entered, in that unit. A number typed or made in a unit lies on that unit's 0.05 steps and no other's, so it gives
  its unit: the log is saved and sent with each such unit left out (`storedJson`, merge.ts), read back from the number
  at load (`unitField`, normalize.ts), and compared as absent (`canon`), so a log saved before units were stored is the
  same log, and a unit its number does not give is saved. A unit is also read from a number for a load the app made
  (`unitOnGrid`, units.ts) and for a plan item's step, which has no unit field (`planStepUnit`); `tests/hygiene.js`
  holds the modules that may. A migration only adds;
  it never overwrites a value the lifter set. A new optional field stays absent when unset, so record hashes and
  sync are unchanged. A change to stored shape needs a `normalize()` default, a migration if it changes meaning,
  and cases in `tests/migration.js`.
- **The log on the phone (2.85, NEW-215):** kept in the phone's database (`logstore.ts`), one entry a document as the
  account's are split, a save writing the documents it changed and nothing else, with no size limit but the phone's.
  Every save is first written at once to a write-ahead copy in localStorage (the documents written recently, each with
  its write's number), so a tap is on the phone the moment it is made and another tab hears it at once; the log on the
  phone is the database with that copy on top, and the database takes a document only from a newer write. The sync's
  notes are written after it, never ahead of it; a write localStorage refuses goes to the database alone, and every notes
  write waits for it (`logOnPhone`). The first start moves the old one-text save in and leaves it where it was for Undo's days
  (`UNDO_DAYS`), so an older build still reads the log; what an older build saves there after is joined in against it (`takeOlder`), against nothing
  once it was let go. The sync's notes (the documents', the rows' and the rows' small key) are kept under keys of
  this build's own (`SYNC_KEY`, `ROWS_KEY`, `NOW_KEY`), read from the old ones (`NOTES_BEFORE`, storage.ts) until first
  written: the old ones stay as they stood with the old save, a pair an older build (a merge reverted) reads as a log and
  notes that agree, so it takes in what is newer and never reads what it lacks as deleted, and they go with it. The
  preview reads the live log there, read only (`liveStored`). Without a database the log stays one text in localStorage.
  A tab that cannot reach its log, its database not opening at the start (`inDbHere`) or not read since (`logLost`),
  runs no further: one line over its page, the rest of it inert, "Your log did not open: close and reopen the app"
  (`LOST_LINE`, page.ts `lostShow`), nothing written or synced (`syncMayStart`), and the next start reads the log
  (NEW-301, RC50, RC51); a change made as that read fails is not kept, and the line says so at once (NEW-303). A sync
  decides and sends only on the log as stored: while another tab's documents are still being read, or where its tab
  cannot reach its log, the rows' pass stops (`otherTab`, rowsync.ts; RC52-1), and so do the documents' send and pull
  (`cloudFlush`, `pullAll`; NEW-310). An open slow to answer is waited
  for, the page saying so after 4 s and taking the line away once the log is read. A database gone with localStorage kept: the old text moves in again with the notes that pair with it
  (`notesBack`; NEW-302). A write's number goes on from the newest the database or the copy holds (REV49-2). A tab's own
  write that neither the database nor the copy holds is joined against its document as it stood before it, and written
  again (`lose`, logstore.ts; RC50-3). A tab tidies the copy only as it last read or wrote it, and a write too large
  for localStorage is published in the copy as its transaction begins (its documents in the database alone), so no
  write is taken as heard where it was not and no two writes share a number (`tidyWal`, `bulkWrite`; RC53-1, NEW-305).
  The log taken in from the account is written with another tab's unheard save joined first (`writeTakenIn`, save.ts;
  NEW-306). While another tab's documents are read, a save waits and no note is written while it does (`logOnPhone`,
  `saveWaits`; RC54-6), an edit made meanwhile keeps the moment it was made (`markEdit` in `saveNow`'s wait; NEW-308),
  and that tab's notes are taken in with its log (`mergeIn`), not before (`onStorage`, as `notesCatchUp`; NEW-307,
  RC54-1). A large write keeps in the copy what the database lacks, and is published again once in (`publishAgain`;
  RC54-2, RC54-3). A read of the database whose copy changed meanwhile is taken as of the copy before it (`logFromDb`;
  RC55-4). A tab's notes wait while the other tab's, for this log and account, are not yet taken in with its log, and go
  over notes of an earlier log or another account at once (`saveMeta`; RC55-3, RC56-1). Notes of a later log (the other
  tab signed out, or in) are taken whole with the log they describe, by a step before it reads or sends and by a
  sign-in, and a sync whose account they no longer name stops (`notesMoved`, `readStored`; RC57-1).
  A change names the documents it touches where it touches few (`act`): the workout's alone (`inProgress`), or the log's
  core (settings, lifts, routines, injuries, breaks, Recently deleted) and the workout (`core`, 2.87), never a dated
  record; its save makes only those into text (`docsIn`), the look for edits reads only those of every change since the
  last look, each added as the change is made (`lookAt`, before its save), its failure copy covers only them, and the
  suites check every
  such change against the whole log as it was just before it (`IRONLOG_CHECK`, tests/h.js). As the page is hidden after
  such a save the log is written whole once more (`wholeOnHide`). An Undo step keeps the documents its change changed,
  before and after it: those before made from the log as the change begins (only those it names, where it names them),
  compared as it ends with those it leaves (`stepDocs`), which its save then writes; Undo reads steps of either form, an
  older build's whole copies of the log too (2.86).
- **One copy's account work at a time (2.91, `gate.ts`):** every step of account work (a send or a pull of the
  documents, a rows pass, a sign-in's first read, Sign Out, Switch back) runs under one Web Lock across a phone's copies
  of the app (`accountWork`), a copy frozen holding it given up after `LOCK_MS`; taps never wait for it. Every step reads
  the gate mark as it begins, checks it before each request and after each answer (`gated`, inside `storeOf`, so no
  request goes round it), and commits (the sync's notes, the rows' notes and small key, the log taken in) only while it
  holds (`gateHolds`); each commit, and each change of the log the notes describe (a sign-in, a sign-out, notes
  forgotten), writes a new mark (`gateMove`). A step whose mark another copy moved stops (`Moved`), writing and taking in
  nothing it read, and starts again from the log and the notes as stored (`step`, `freshRead`), at most `MOVED_TRIES`
  times. This one rule replaced the checks RC55 to RC62 added one by one (docs/ARCHIVE.md lists them and the scripts that
  still hold each: `tests/rows.js`, with the gate turned off in a copy that must fail, and `tests/integrity.js`). A row
  read before the copy its note holds is still left to a later read (`heldLater`; RC60-5).
- **Sync across builds:** settings keys keep one order across builds; records keep unknown fields in the order they
  came (`keepExtra`); a new field is relied on only once every device runs a build that keeps it. `normalize` writes
  nothing that depends on the device or the date it is read on: it also runs in the sync comparison, Undo and imports.
  A first sign-in keeps everything the phone made (sessions, weigh-ins, cardio, a workout in progress, routines, custom
  exercises, injuries, breaks, eased areas and the plans weeks ended with; every list core holds, `CORE_ARR`, joined
  record by record, `firstJoin`, and a setting absent unless set and set only on the phone, `joinSettings`) beside the
  account's, with no Undo, but the phone's starter routine left as it came with no session or workout on it (`dropStarter`; RC57-3, RC58-3);
  Sign Out takes the log off the phone only as it reached the account, a change made while its request is on its way
  keeping the log there (RC57-2); what the lifter makes is a record of the log's
  own, never a value inside the settings, so two devices each making one keep both (2.83, V 2026-12-08); of two workouts in progress, the other device's ticked sets are saved;
  demo data never goes into an account (r55). A lift both logs hold, there or when a log kept aside is joined, is joined
  field by field: a setting made on one side only is kept (`joinExercises`, normalize.ts). A record changed on two
  phones or in two tabs keeps the later edit by that record's own edit time, kept in the sync notes and sent beside
  its document (`recAt`, `rt`), never in the record; where either copy has none (an older build), its document's edit
  time decides, and between tabs the other tab's copy (2.76). A session two tabs both changed is joined set by set and
  field by field against the last save both shared (`tabsJoin`, sync.ts), where its sets carry row ids. Every time a phone writes is later than every time it
  has seen (`laterThanSeen`). These times move only for the lifter's change: what the app writes on its own (a fix
  made at start, its own bookkeeping, a name it keeps, a newer build's reading of an old log) is sent, but moves none
  (`app` in act.ts, `editsNoted` and `seenAsIs` in edits.ts). The moment a record was deleted (`at` in Recently deleted)
  is the app's own too: saved and sent, read as absent wherever two copies are compared (`deletedAt` in merge.ts).
- **The account's rows (2.78, first phase; `rows.ts` with `rowsnotes.ts`, `rowslog.ts` and `rowsmirror.ts`, `SUPABASE.md` Part 8; the design is in the project,
  claude/ironlog-2.78-design.md and its second part):** the account also holds one row per record, and the documents still decide
  what the log is. The rows' modules make the rows say what the log says after each sync of the documents and never
  change the log (they never call `setState`), never write the document sync's notes, and send their requests
  outside the sync's queue; a failure turns it off until the app is opened again and is said in Settings > "More".
  What it sends is worked out from the log's content against the row it last knew, never from a note that a
  change happened. A row's time is the one the documents hold for the record. A row the account changed, or holds
  as the later copy, is left alone for a minute and a whole read of the documents before the log's copy is sent
  over it, and that is recorded; the wait is noted by the read that brings the changed row in (`takeIn`), whichever
  part of the rows asked for it. One pass runs at a time across a phone's tabs, on the notes as stored. The account joins every write itself (the trigger in Part 8): a phone never
  decides a row's version by arrival. The layout row (`meta/layout`) says which layer decides and the level of
  build it asks for: a build that does not know it stops syncing and says to update (`rowsGate`, read whatever
  else failed; kept on the phone so the next app open knows before its first request; what cannot be read in it is
  read as more than the build knows). An account a phone syncs asks for that phone's level before anything is written
  (`raiseLevel`, one write guarded by the account's last change, every other field of the layout kept, timed past the
  layout as the phone knows it, as every write of the layout is: `pastKnown`), so a phone on a
  build that would drop what a newer one keeps as records stops and says to update, its log kept, and syncs once
  updated (2.83, level 3, V 2026-12-08: "fix everything ... especially 2"; 2.84, level 4: a week's plan kept on any weekday); a new account's first layout and **Switch
  back** write this build's level. The SQL is one text in `SUPABASE.md` (the preview's is the live table's with the name changed);
  every suite reaches it through `tests/rowsdb.js`, a real Postgres engine, so no suite keeps a copy of the
  account's rules in JavaScript. A rule added to the rows' modules or to the SQL gets a copy with that rule broken that
  must fail (`tests/rows.js`, `tests/sql-rows.js`, `tests/sql-docs.js`, `tests/sql-errors.js`).
- **Once the rows decide (2.79; `rowsync.ts`, `rowsapply.ts`, `rowsswitch.ts`, `rowsgate.ts`; the design is in the
  project, claude/ironlog-2.79-design.md and its second part):** an account switches by itself at a daily check once
  every device seen in 30 days is on a build that lets the rows decide and has had its clean days (three on the live
  app, none on the preview: `CLEAN_DAYS` in config.ts); a record the documents took out with no
  device's mark deleting it is a difference (V, 2026-11-27, decision 2); **Forget it** lets a device no longer used go.
  The switch is one write guarded by the account's last change, made only where the log, the rows and the documents
  were just proven equal and the documents are guarded (SUPABASE.md Part 9): from then a document write without
  `back` is refused. A phone then syncs by the rows alone: each record by its content against the table, kept,
  taken, joined or the later edit by its own version; the account's layout is heeded at every answer. Wherever two
  copies of a record meet (a row read in, a crossing either way, the look) one rule decides, `decide` in rowsrule.ts,
  the only module that does (`tests/hygiene.js`), and a copy it keeps or joins is timed just past the copies it met, never as now; two copies in Recently deleted are ordered as the account orders them, the copy by its version and the deletion by its mark. Two different
  workouts each stay on their own phone (decision 3). **Switch back** writes the log and the photo over every document, then the
  layout back with the documents deciding, at this build's level, with `made` kept and `hold`; every other phone crosses back however it learns
  of it, once the account, asked at that moment, says so (what a tab holds of the layout can be older than the account's), reading the documents into its log with each of its own changes not yet in the rows decided against the
  documents' copy by the same rule. A write with no answer is never forgotten: one the next read does not bring is
  superseded, the record sent again as the log holds it, so a write that lands late never undoes what came after. Two tabs of
  one phone that change one session in the same moment join it set by set against the last save both shared (`tabsJoin`).
- **The app's error log (2.79, `errlog.ts`, SUPABASE.md Part 9):** only faults, cut to a fixed shape with nothing of
  the log, a field, a name or an email; once a visit each, ten at most, signed in and online, never waited for. The
  phone's own log (Settings > More) keeps faults too: a request the network did not carry is not one, by the error's
  own code or words, never by whether the phone says it is online (2.81, NEW-270; `noSignal`, providers.ts).
- **Numbers:** no number without a source in `docs/EVIDENCE.md`; a convention is labelled as one there and as a rule of thumb on screen. Studies are named in the Guide's Sources, not in tips (V, 2026-11-08).
  Trends are never shown as a 1RM; a muscle with no clear lift reads unclear, never 0%; weight lifted is never a
  percentage against last week; no projections. Deloads and lighter loads are whole steps, never under the bar on a
  barbell lift typed as the total. One rule for every session (V, 2026-10-18): a lift sets its next target only at
  its usual load and reps for the sets it is held to: its plan's, saved with the session, once it has done them, else
  its usual, never more than the plan (`setsHeldTo` in usual.ts; each case a row of `tests/usual.js`, the history in
  docs/ARCHIVE.md, CL-2); with fewer sets or a
  clearly weaker reading the target repeats and the session still counts for the trend and PRs, and for stalls
  unless its sets were skipped (V, 2026-11-15, NEW-165, `stallLeftOut`); done
  lighter it sets no target or trend, and done in full on a
  lighter or deload day it is a full session (a day's label never overrides what a lift did). A break of more than
  four weeks restarts a lift's readings, and the weeks counted (averages and adherence) start after it. More than
  six months off, a lift starts fresh: nothing from before the break is asked of it, while its records and PRs read
  every session and All-time bests shows the best since you came back beside an older best ever (V, 2026-11-10,
  NEW-110, `sinceLongBreak`). Stalled, rising and a muscle's trend read only a lift being trained now, which one
  taken out of the routine is not, outside Freestyle (V, 2026-11-15, NEW-166, `ExStat.current`). A session
  marked New machine or gym restarts them too, its PRs, bests and dumbbell steps with them, and keeps every session
  shown (`liftReadIn`, r61). A machine, cable or Smith lift is read per machine (V, 2026-11-14, 390 C): its ⋯ Machine
  sheet lists the machines it was done on, by the names the lifter gives them (one with none by its last session's
  date and weight; V, 2026-11-15, NEW-168), the one in use said on its card once named, with how it is set (`machineSet`, kept with the machine and asked first in a machine lift's note sheet; 2.78.2, NEW-222); its target, PRs, bests and readings come from the machine
  it is on, the one last done on unless another is picked; its sets and volume count as one exercise. Its kg or lb
  and, on a machine or cable lift, whether it is loaded with a stack or plates are the machine's own (the full review's
  L4-5; 2.80, V's friend): the unit picked while the lift is on a machine (`machineU`) and Stack or Plates picked in its
  lb sheet (`machineKind`) are kept for that machine as its name is, whether or not a session is on it now, and read
  wherever the machine is in use (`EXIn`, model.ts, the machine in use worked out on each read by `machineInUseIn`,
  the one rule the sessions a target comes from and the machine a session is saved on ask too),
  never copied onto the lift, so a pick, a workout begun, a lift added, a date moved, Undo, a workout set aside, a past
  workout, an edit and another phone all read the same (REV42, NEW-257); the record as stored is `exStoredIn`'s, and
  what a sheet shows of the lift is what its Save keeps. On a lift with a unit picked on a machine, one with none picked
  reads the unit its last session was typed in, a new one the unit of the machine it was added from; a lift with none
  picked follows its own unit, the app's, on every machine. A machine with no kind picked reads the lift's own. Edit exercise
  shows the lift as on the machine in use, and how it is loaded, changed there, is set for every machine. Stack reads as the library's pin machines, Plates as its Leg Press; the
  number typed is what is on the machine either way, so no set logged changes, and a lift read as a stack steps as
  one. A machine lift's session names the machine it was done on
  (`mc`) when it is saved or a machine is picked for it, and an import of the app's own file by the machine's name,
  joining the lift's machine of that name (L4-14). A session that names none (saved before sessions named their
  machine, or by a build or a file that names none) is read on the machine its New machine marks give: that of the
  last session before it that began one, as every build since 2.70 reads it. Nothing is named as a log is read: naming
  those sessions as the log opened made each one read as edited against the copies the sync, the other tab and Undo
  hold, which brought deleted sessions back and lost corrections (REV24-1, REV24-2). A change that would move a session it does not touch to another machine names
  that session where it was, as part of the change, and a session the change puts in Recently deleted keeps the
  machine it was on (`keepMachines`, act.ts; V 2026-11-15, REV22; 2026-11-16): a session moves to another machine only
  by a pick, never by another deleted, moved, restored or logged before it. A name
  the app keeps is marked kept and is no one's edit: every comparison of two copies (sync, Undo, a first sign-in,
  Recently deleted, duplicates) reads it as absent and keeps it where the copy kept names none, so it never beats a
  lifter's correction or pick; an edit in which no machine is picked keeps it one the app kept (L4-12); and only
  `machines.ts` writes a machine's name (V, 2026-11-16, REV26; `tests/hygiene.js`). A ticked set
  of 0 reps is a missed set: kept and shown, counted toward no volume, PR, estimate or trend, read by the next target
  as a set short of the range and as 0 reps, so its session reads below its usual and the target repeats (V, 2026-11-04,
  387-B3), and sets missed never earn a step up (r56.2), and asked about first when its load is well
  under the session's working load (r55.1). A row's grey load is always one a tick takes with no question: a load or
  reps the tick would ask about, typed and not yet ticked, stays in its own row until fixed or logged as typed, and
  with Fill in suggested loads on each row holds what it would show in grey (2.80, NEW-263, NEW-264; `greyWIn`,
  oddloads.ts). A load the lifter typed, stepped or confirmed is theirs whatever its number, never moved as the app's
  (`appMade`, worksets.ts), and Mark them done and save keeps what each row showed (2.81, REV43). A lift's first set, with nothing today and nothing on the lift, is read against its Heaviest available,
  else ten times the heaviest set logged on any exercise (2.81, NEW-269; `ODD_FIRST`). With Your gym's plates set, a bar lift's loads are ones the bar and those
  plates make (r55.1). A week is the seven days from the day the lifter's week starts (Settings > Your Training, **Week
  Starts On**, Monday unset; `weekStartIn`, model.ts; 2.84, V 2026-12-08), everywhere a week is read; a fixed-weekday
  routine keeps its weekdays. A week is read against the plan it ended with (V, 2026-12-08), the same on its last day and
  every day after: this week the plan in use; a past week the plan kept with it (`weekPlans`, by the week holding its
  middle day: a change of routine, days or Freestyle keeps the new plan with this week once trained in, and the plan in
  use until then with every past week that recorded none, `keepWeekPlan` in act.ts), else what its routine's workouts
  recorded (`pw`), else the plan in use; and a lift's session by the sets its plan gave it then (`ps`, r58). A PR is a PR on any day, and a change of units or gyms is never one.
  A break set with Take a Break is dated days, a day in one break at most (where two cross, the later start takes its
  days, `cleanBreaks`; REV48-3), and an area has one injury, two flagged on two phones being one (REV48-5) (`breaks`, the log's own list, each named by its first day or its
  workout and day, breaks.ts; 2.83, NEW-283); the rest weeks and deload week older builds kept in the settings and beside
  them are read into that list on the days no break of the lifter's own holds and kept nowhere else (V, 2026-12-08: "all
  such patterns must be rectified properly"): a rest day asks for nothing and its
  week that much less (`weekNeedIn`), so a week all rest neither joins nor breaks the streak, and adherence and the
  averages pass it; a session on a deload day is a deload, marked before or after it was saved; a workout let go with
  **Skip It** is not owed that week; a lift's chart draws its deload and lighter sessions off the line and one held for
  an injury on it, ringed in red.
  A PR is a set stronger than every earlier one, this session's earlier sets included, the same PR on every screen
  and said at the gym as the list counts it (prs.ts `prOfSet`, one rule for the row, its message and the list; V,
  2026-11-17, decision 1); a heavier set that is not one is Heaviest yet (r58): 102.5 x 8 after 100 x 10 at the same
  effort. A lift's load step is its own, set by any of its three editors, 0 a fixed load on every day (2.75). An
  exercise any record still names (a routine, a session, the workout open or set aside, Recently deleted) is hidden
  from the library, never removed, and a lift the log does not hold counts to no muscle. A muscle has a weekly target by default only when lifters train it directly for size
  (`TARGETED`); any other is tracked only until the lifter gives it one, which then counts everywhere (`hasTargetIn`, r58).
- **V's rulings on screen:** Today's card has two buttons under its start, each with a dropdown triangle: **Change**
  (another way to train today, **Skip It** among them) and **Take a Break** (a Deload, Rest or Injury, a start and a
  length, ending by itself; Lighter Day is its one-day deload); a break on today is a pill in its date line's place,
  and on a rest day the start is **Train Anyway**, not orange; the card carries one banner at most, in its kind's
  colour and icon: an injury's ask, a workout carried over from earlier in the week (**Skip It**, **Do X Instead**),
  then the deload ask after `DELOAD_ASK_WEEKS` straight weeks (V, 2026-12-07, NEW-283). Stats answers first (V,
  2026-12-13, NEW-322): three tiles (this week's workouts as the ring counts them, the streak, and the lifts with a PR in
  4 weeks, a lift counted once: `liftsWithPR`, as Today's tile counts them), then the coach's one change unless it is
  about one lift, which its card and its workout say; then a
  section a question, Work Toward (goals and the PRs a rep or two away, `withinReachIn`), Strength, Records, Muscles,
  Consistency and Body. No word or count is read from the lifts up, stuck and down, on Stats, Today's Coach or the
  title of Today's Workout Preview (V,
  2026-12-13: a lifter is not expected to beat every lift every month, and a count of stuck lifts only discourages):
  Strength shows wins, the lifts moving up, and weak spots by muscle in strength terms (`muscleStrength`: a clear trend
  falling, or flat with a lift stalled), the muscles rising and holding in a line each; a stalled lift is said on its
  own card and in its workout; a time window or a change over time is never cut as clutter (V,
  2026-12-13): Muscles averages 2, 4 or 8 weeks, 4 unless picked, its radar, bars and one action on the same weeks
  (`regionWk`), the PR tile gives the 4 weeks before once the log covers them, This Block vs Last keeps its block length
  (Auto, 4, 5, 6 or 8 weeks), the day grid reaches back 6 months or all of it, and Weight Lifted shows load times reps
  week by week, Today's lifted line opening it; the radar on
  Muscles is drawn from what was logged, never the routine's plan, and always draws, with muscles on target counted as
  the map counts them (`onTarget`); no Planned chip on Stats; the plan's usual-range note is a quiet line on Plan, never a flag and never on
  Stats; no other app is named anywhere a lifter reads, a tip or the Guide included: a number from one keeps its source in docs/EVIDENCE.md (V, 2026-12-05, NEW-280; tests/wording.js 8); no wording about shared phones, someone else or another person; no
  Comeback (former bests); no restyle without V's direction; Sunset Coast (2.77.1) is a style beside Standard, chosen in
  Appearance, changing colours and Today's art only, never a layout, flow or number, with nothing from a game or another
  app on screen (V, 2026-11-21); "on target", the 1RM display and mid-workout
  adjustments on by default are V's calls; each pill of the step strip is plain minus and plus around one number, what a
  tap adds or takes off: on the load the spacing of the lift's own loads where the set sits (`tapStepIn`, its Load step
  with no load), 1 on reps, said with its unit in one even line, "10 lb", "1 rep" (V, 2026-11-30, NEW-266); above a
  workout's first lift only its name, its ? and one **Workout** button, whose sheet holds the date, Check-in, Short on
  time, Bodyweight, Save for later and Discard (Discard also beside Finish; a past workout or an edit keeps its date
  and minutes in sight), and a lift's target box the target, then last time's date and the heaviest set on one line, each whole, a line each
  when they do not fit (V, 2026-12-02, UAT-6, `wkmenuSheet`; NEW-272, `factsLine`); under a lift's name its muscle,
  sets and range, and effort on one line, on the unit badge's row below the name and the three round buttons, with no
  rest seconds, which the rest timer says as it starts (V, 2026-12-02, UAT-15); a new install starts with reps in reserve
  off and auto-mark on, a phone already in use keeping what it has, and with RIR off nothing a lifter reads names it but
  Settings' Effort (RIR), what turns it on and the Guide: effort is said as reps to spare (`effScaleOf`, format.ts, the
  one scale the screens and the engine's lines read; tests/wording.js 6, NEW-276); where a lifter meets it, it is
  switched either way by its name, **Reps in Reserve**, with Undo: the workout's ? ends with **Turn On** or, on, **Turn Off**
  (rating is optional), and the recap after the next workout says so once on the phone, a line where it applies
  and not a message (Messages, below; V, 2026-12-03, NEW-275, NEW-277, NEW-278); the top bar sits at the top of every tab and scrolls away with the page, its
  pull-down opening the calendar only with the page at its top (V, 2026-11-12, NEW-138), out of the bar's bottom edge with the bar in view above it (V, 2026-11-12, NEW-142).
- **Copy:** short, plain, specific; the number and the action on screen, the reasons in a tip or How this works; no
  em dashes, hype or exclamation marks; the serial comma in any list of three; estimated minutes only through
  `estMin` ("~N min"); the first-run Set up page stays under 400 characters, in lines of 45 at most. Code comments
  explain why, not what, in full sentences, and tell no history: no tracker row, and a build only where the code reads
  what it saved or does (CA-4, `tests/hygiene.js`); the history is docs/ARCHIVE.md's.
- **Messages (V, 2026-11-10, 2.48):** a toast says what the tap just did (with Undo when it can be undone), an error,
  news about the log from storage and sync, or a one-time tip shown when nothing else is; an ask or advice lives
  where it applies (a card, a line on the item, a tip), never in a message, and nothing repeats what is on screen.
  One tap is one message: what one tap says is joined, never one over another, and news about the log is never lost
  (`toast.ts`; `tests/messages.js`). A sheet is the lifter busy with something else: news and the app's one-time notes
  never show over one, and a one-time note goes through `noteOnce`, never its own wait for the toast (2.78.1). Today
  carries one line above its start card, never two (V, 2026-11-25). Only `toast.ts` looks at the toast
  (`tests/hygiene.js`).
- **Words (V, 2026-11-25, 2.78.2):** few words, plain ones. A screen says a thing once (no row of buttons over sections of
  the same names, no count or name said twice in a header; V, 2026-12-08, 2.88), and help reads as a person talks:
  contractions, one point a sentence. No paragraph a screen or sheet shows on its own past 22
  words (more goes behind an i, a fold or into the Guide; a question in paragraphs, a blank line starting one), no
  message past 15, a routine's line who it is for in 5 (`tests/wording.js`; a name, number or list from the log counts
  as one word, so app words a placeholder picks are counted when written). A cut keeps the fact, the condition or the
  next step: a refusal says nothing was done. Nothing a lifter reads says "sync" or "cloud": the account is "your account" and a log is
  saved to it; a logged error's own words are diagnostics. A button's or a screen's name in the app's words is bold: `**Name**` in a string (drawn by `marks.ts`),
  `<b>` in markup and the Guide; never in a heading; emphasis that is not a name is `<strong>`. Every name is in Apple's
  title style (V, 2026-12-03, NEW-279): a tab, a section's or a sheet's title, a button, a chip, a tag, a setting's label,
  a muscle, a library lift and a name in bold in a sentence, every word capitalized but articles, coordinating
  conjunctions and prepositions of four letters or fewer, unless first, last, after a colon or a bracket, or a verb's
  particle (**Reps in Reserve**, **Save for Later**, **Turn On**); a heading or a sheet's title that is a sentence keeps
  sentence style and ends with its stop (tests/wording.js 7, which reads the names drawn and those written in the
  source, confirm sheets included). A library lift renamed keeps its old name in `LIB_NAMES_BEFORE`; one renamed to the
  title style is saved by its old name (`LIB_NAMES_SAVED`, merge.ts `savedAs`), so no log is rewritten.
- **Screen frame (2.78.1, NEW-218):** the page scrolls inside `#page`; the document never scrolls, so nothing an
  iPhone does to the visible area can carry the bars along the bottom up the screen. The page is scrolled by
  `frame.ts` or by an element's `scrollIntoView` (which scrolls the frame), never through the document, and the frame
  adds no second status bar: it begins under it (`tests/hygiene.js`, `tests/frame.js`). The keyboard is the frame's
  too (2.78.2, NEW-224): while one is up for a field in the page, `frame.ts` ends the page where the keyboard begins,
  the bars along the bottom step aside, and the page's own scroll shows the field above the keyboard, so iOS has
  nothing to move; the height is learned the first time and fitted for as a field takes focus after that. An
  iPhone's keyboard and pickers are checked on the preview on an iPhone before a merge (OWNER.md F2, F3), since no
  engine here has them.
- **Phone:** 44 px touch targets, no sideways scroll at 320 px, light and dark both checked. A title marked `data-fit` keeps to
  its lines by stepping its size down (`fitLines`, view.ts): an exercise's name two lines beside its card's buttons from
  375 px up (NEW-274). A number and its unit never split across lines (`keepUnits`, view.ts, where text is drawn, across
  the text a template splits; NEW-273): a suite reads that space as `\s` or builds the line `asDrawn` (tests/h.js). Rows of seven (the
  week bar, the calendar, Consistency) reach 44 px from 375 px phones up; at 320 px seven cannot. No code moves a sheet
  with the on-screen keyboard (Safari does not shrink the page for it, and code that did fought iOS): a sheet you
  type in opens tall, its fields at the top, so they are never under it (PENDING 322). The page's fields are fitted
  by `frame.ts` (the screen frame, above), which moves nothing iOS moves. No browser here has an on-screen
  keyboard, so a change to how sheets meet it is tried on V's phone before a release carries it.
- **One source (V, r49):** a value that names, identifies or configures the app is defined once, in
  `src/app/config.ts`. Every storage key, cache name and backup mark is built from `STORAGE_ID` ("ironlog"), which
  never changes: a phone finds its log only under those keys (`tests/r49.js` holds them). Outside addresses and
  library versions come from config too; any other outside address must be listed in `ARCHITECTURE.md`.
- **Modules:** new code goes in `src/app/` as strict TypeScript: no `any`, every cast and `!` with a comment saying
  why, every export with a comment saying what it is for, every `catch` logging the error or saying why it is
  expected, formatted by Prettier. A raw value (a save, a document, a note) is read through `rec`, `arr` and
  `parseJson` in `records.ts`, never cast in place. `src/app/` imports only `src/app/` and lit-html (pinned exactly
  in package.json, bundled into the page by `scripts/join.js`, never loaded from an address), each module only from
  its own layer or below (`ARCHITECTURE.md`), never in a circle. A moved screen draws with lit-html and writes to the
  log only inside `act` (the check, the Undo step, the change, the caches dropped, the save and the sync, in that
  order). A function of the
  model reads nothing but the model and its arguments: no clock, randomness, store, page or changing module value
  (new engine or analytics code takes `M` first; the screens reach it through an adapter in `live.ts`).
  `tests/hygiene.js` checks these.
- **Code:** edit `src/`, then `npm run join`. Never reuse a class name the app has (`.tv`). A style attribute carries only
  a value worked out as the page is drawn; a fixed one is a `u-` class in the stylesheet (r65). Image tags in the
  script are written `\x3cimg`. Any new inline script, outside host or `eval` needs the Content Security Policy in
  `scripts/build.js` changed with it. Keep `window.__ironlog`: it is how the tests reach in.
- **Tests:** a new check goes in the suite of the feature it checks, never in a suite named for a release (V, 2026-11-10, CA-1; `tests/hygiene.js` refuses a new one). A feature's rules (its spec) are built from the code, V's rulings decide, and where neither does, what a knowledgeable lifter expects; where the code and that disagree, the code is fixed with a test. V is asked only a real decision of taste, never to approve a spec (V, 2026-11-11, CA-1). Never weaken or delete an assertion to make it pass. Suites reach no outside service, but for `tests/supabase-real.js`, which runs only in its own job against the test project (OWNER.md G1). A suite left out
  of the WebKit run is in `WEBKIT_SKIP` in `tests/run.js`, with the reason.

## Releasing

- Bump `APP_VERSION` in `src/app/config.ts` for every published build, and `DISPLAY_VERSION` with it (the minor
  number up one per release, the major for a large change, a third number for a small release put in before the
  next minor one: 2.77.1, V, 2026-11-21); `STATE_VERSION` only when the stored shape changes.
  The build named at the top of this file is the one in config (`tests/hygiene.js` checks).
- Work on a branch named after the build it carries (`r80` for build r80; V, 2026-11-07: branches named a build ahead of their own read as a skipped build), and open a pull request. `.github/workflows/publish.yml` runs every suite in Chromium and in
  WebKit and, if they pass, publishes the preview to `gh-pages` under `preview/` (one slot: the latest pull request
  wins). A merge into `main` runs them again and publishes `dist/` to `gh-pages`. Open apps show "Update ready" with
  Update (r60; "New version ready" with Reload before) the next time they come to the foreground.
- `main` is protected (a pull request and the `test` check). Claude merges the stack in order through GitHub's API once
  every job on each head is green (V, 2026-12-13). Check GitHub before saying whether a pull request is merged.
- A check that fails on GitHub writes each failing line as an annotation, readable without a sign-in:
  `/repos/vqx7/Ironlog/check-runs/<job id>/annotations`. A suite stopped at the 15-minute limit says so, with the
  last check it passed; teardown goes through `settle` (`tests/h.js`), which names a step that stalls.
- By hand, if the workflow cannot run: `npm test`, then `git worktree add ../pages gh-pages`, copy dist/* in,
  commit, push.
- A suite holds the build under test to its rules. An old build is opened only to show a new test fails on it (the build
  before), to load its saves (`tests/migration.js`, `tests/wayback.js`, `tests/mixed.js`), or where V's ruling names an old
  build's look (`tests/r70.js` section 5, r69's compact rest pill; `tests/r66b.js` section 5, r65.2's buttons;
  `tests/r33.js` part 1a2, r32.1's At a glance). A deliberate change never adds an exclusion to a comparison: the
  comparisons that had them were retired or replaced by rule checks in 2.40 (CL-3; docs/ARCHIVE.md lists each).
