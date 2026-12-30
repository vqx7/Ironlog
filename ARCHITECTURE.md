# Architecture

Where Ironlog's code is going, how it gets there, and the rules that hold on the way. Written in r49 (V, 2026-10-16: real modules, one source for every value, no hard-coding, built like a professional codebase). PENDING item 303 tracks it.

**Since r54 (V, 2026-10-18, PENDING 316).** The token-for-token move check (`tests/moved.js`) and the planted-bug testing of the checks are retired: what they proved through r53 stays proved, and code from here is held by the behaviour suites, the type checker and the rules in `tests/hygiene.js` (layers, no `any`, commented casts and exports, nothing behind the model's back, the ratchet below). Legacy code may be fixed in place with a failing test first; a screen being changed substantially moves into `src/app/` as a whole. Where the sections below describe `tests/moved.js`, its `edits` or the statement-for-statement hold on the legacy script, they record how phases 2 to 3b and r53 were proved, not a rule in force.

## Why

Ironlog started as a Claude artifact, which has to be one HTML file. When the artifact was retired on 2026-09-27 the code stayed in that shape: one script, every function and value in one shared scope, screens built from HTML strings. r36 cut it into 24 files, but they are pieces of one script, not modules. In that shape any part can read or change any other part, a value can be typed in many places, and nothing but the tests stops either. Typed modules with clear boundaries stop both before the app runs.

## Where it ends

Every line of the app is in typed modules under `src/app/` since r63, with the page's markup and styles in `src/01-03`
and `src/99`. Each module's layer, size and purpose is in **The module map** at the end of this file, written from the
code by `scripts/inventory.js` and held to it by `tests/hygiene.js` (2.92): it replaced the hand-written map of r49,
which named about 40 of the modules there are now.


- **TypeScript**, strict, checked on every test run (`tests/hygiene.js`).
- **esbuild** bundles it into the one inline script the page needs. Every suite opens the page as a file, where module scripts are refused, and the installed app's Content Security Policy fingerprints each inline script, so the output stays one inline script. A larger toolchain such as Vite (a dev server, with Rollup or Rolldown for production) would add nothing this app uses.
- **Modules with one-way dependencies**: config at the bottom, then data, engine and analytics (pure functions of their inputs), then storage and sync, then the screens. A module never reaches into another's internals. Every file under `src/app/`, at any depth, is a `.ts` module named by its path, in a move or written new, formatted by Prettier, with a comment on every export. Since r51 `tests/hygiene.js` holds each module to its layer in the list below, the one place the layers are written: an import goes only to the same layer or below, the engine and the analytics (2b and 2c) each read the core and never one another (2.97, item 54), a new module is added to the list, and no import goes round in a circle (the bundle turns a module's `const` into `var`, so in a circle a value read before its module has run is `undefined`, not an error).

Layer 0, config and record shapes: config, types
Layer 1, data: util, units, library, routines, formulas, records, setkinds, machines, gym, profile, breaks, model, layout, md5, messages, days
Layer 2a, the core, what the log says: session, loads, setread, usual, judge, prs, trend, goals, format, logindex, bests, time, due
Layer 2b, the engine, what to do next: nextload, lines, setplan, loadsteps, planmax, linewords, askwords, engine, lineasks, oddloads, rowask, adjust
Layer 2c, the analytics, how it is going: targets, charts, weeks, rewards
Layer 2d, advice that reads both: plans, coach, pick, importing
Layer 3, storage and sync: chunks, merge, modals, store, live, providers, normalize, storage, gate, logstore, save, syncnotes, edits, twoplaces, firstjoin, sync, act, pics, photo, park, rowsnotes, rowslog, rowsread, rowsapply, rowsrule, rowsmove, rowsync, rows, errlog, timing, region
Layer 4, screens: frame, folds, marks, icons, feedback, effort, toast, timer, pagedrag, tips, guide, sheets, sheetsmisc, notepics, bwnudge, sheetslift, sheetsplan, sheetsexercise, sheetspicker, sheetsapp, sheetsbreak, captcha, sheetsaccount, sheetsimport, env, outside, display, view, page, update, history, settings, graphs, planlines, plan, stats, calendar, week, map, today, workstate, worksets, workfinish, workout, worktaps, workfields, workdrag, report, account, importflow, demo, actsapp, actsroutine, actspick, actsstart, actslift, actsbreak, screens, events, news, fileout, startfail, notices, todaycard, change, body, statsbody, statsmuscles, statsrecords, statsweeks, volume, liftview, liftpage, liftload, musclepage, rewardspage, sheetsday, sheetslibrary, firstpage, editsections, setrows, setdata, setgym, settraining, setextras, workstrip, workmenu, finishsheet, recap
Layer 5, the page's start: main

- **Screens as components**, one per tab. Each screen keeps its words beside the markup that shows them (one language, so a catalogue of keys would only make the templates harder to read); `node scripts/copy.js --md FILE` lists every piece of text a lifter can read, by module and line, for a wording pass (CA-3, V 2026-11-10).

## How it gets there: the legacy code shrinks

Until r63 the code that had not moved was the **legacy script**: `src/10-*.js` to `src/29-*.js`, joined in name order, wrapped in its original `(function(){ ... })()` so every `const` and `let` behaved exactly as written, with `src/09-imports.js` before it, the real `import` lines through which it read what had moved to `src/app/`. Each phase moved code out of the legacy parts into modules and deleted the old copy in the same change, so nothing existed twice. r63 moved the last of it (the actions, the events, import, the account flow and the page's start) and deleted it: the page's script is the bundle of `src/app/main.ts`, the one module that runs anything as it is imported, and `tests/hygiene.js` refuses a script in `src/` outside `src/app/`.

`scripts/depmap.js` parsed the legacy script and listed every top-level declaration, what it used, which values were shared mutable state, and which declarations were pure and could move as they were. It went with the script in r63; its scope-aware reading of a piece of code, which `tests/hygiene.js` uses on the modules, is `scripts/scope.js`.

**The ratchet** held the legacy script from growing: `tests/hygiene.js` failed when it had more top-level declarations or more lines than the numbers recorded here, or fewer until the numbers were lowered to match. It ended at 0 with the script in r63 (97 declarations in 2,176 lines at r62; 12 in 272 at r63's last step before the deletion); the table below records the phases to r60.


| Measured (scripts/depmap.js) | r49 | r50 | r51 | r52 | r53 | r54 | r55 | r56 | r57 | r58 | r59 | r60 |
|---|---|---|---|---|---|---|---|---|---|---|---| --- |
| Legacy top-level declarations | 928 | 819 | 638 | 518 | 511 | 504 | 503 (`allTimeBests` moved to `analytics.ts`) | 424 (storage and sync moved; `setSaveState` and `syncLine`, the two screen functions the moved code calls, stay) | 390 (History and Settings moved, with the account panel and the helpers only they read; `unitWords` stays with the session) | 312 (Plan, the library and Stats moved, with their charts and the helpers only they read; `minTxt` and `heightField` stay with Today) | 236 (Today, the week bar, the muscle map and the calendar moved; the session screen and the sheets Today opens stay) | 135 (the session screen moved, with the next-set adjustment, the update bar and the session screen's listeners) |
| Pure, movable as they are | 324 | 215 (214 by r51's rule, which also counts browser-only APIs such as DOMParser) | 39 (each waits for its phase, below) | 34 (a call through `live.ts` counts as reading shared state) | 33 (since r53 a call to any module function that reads the store, the live model or the page counts too, `moduleReach`; by r52's rule 40, as effort.ts's `rirScale` reads the store) | 33 | 33 | 30 | 27 | 24 | 14 | 10 |
| Shared mutable names | 61 (`ui` written from 12 files, `state` from 10) | 61 | 56 (`state`, `ui`, `cloud`, `acct` and `acctWait` are the store's) | 48 (the seven caches are the model's) | 48 | 48 | 48 | 33 (`cloud`'s writers are sync.ts's and four account actions) | 33 | 33 | 31 | 14 |
| Legacy lines | 10,452 | 9,863 | 9,134 | 7,585 | 7,436 | 7,388 | 7,360 | 6,366 | 6,010 | 4,905 | 4,099 | 2,769 |
| In `src/app/` | `config.ts` | and `util`, `units`, `library`, `routines`, `formulas` (109 declarations) | and 18 more modules, the store among them (182 declarations: 176 moved, the four shared objects, `state` and `setState`) | and 7 more modules, five grown (the 120 moved as 113: 96 taking the model, 16 unchanged and `invalidateIn`, the caches given by `freshCaches`; with `modelOf`, `LIVE`, `live` and 74 adapters) | and 3 more modules, `guide`, `providers` and `effort` (7 declarations moved, `routineUpdates` and `whyTarget` among them to change, so 75 adapters; 4 added) | and 2 more modules, `plans` (the plan a lift is done at, moved from `routines` to layer 2) and `sheets` (the sign-in sheet's fields kept through a redraw); `plannedSets`, `effShow`, `lastLighterWeek`, `muscleStatus`, `heavierLoad`, `defBand` and `appBand` moved (`lastLighterWeek` rewritten, to the averages' reading of a lighter week), 91 adapters | the same modules, grown by r55's fixes (no module added) | and 3 more modules, `normalize`, `storage` and `sync` (phase 4) | and 6 more modules, `act`, `view`, `display`, `env`, `history` and `settings` (phase 5); `yourdata` gone into `settings` | and 3 more modules, `plan`, `stats` and `graphs` (phase 5), `display` grown with what Today, the sheets and Stats share | and 5 more modules, `today`, `week`, `map`, `calendar` and `outside` (phase 5), `display` grown with what Today, the week bar and the calendar share | and 6 more modules, `workout`, `worksets`, `workfinish`, `workdrag` and `workstate` (phase 5's last screen, split along its seams) and `update`; `act` runs a change made inside another as part of it |

After r60 the table was not extended; the ratchet's own numbers were 97 declarations in 2,176 lines at r62, and none at r63, when the script was deleted.

## The phases

Each phase is its own pull request, tried in the preview before V merges it. Each proves it changes nothing a lifter sees: the full suite in Chromium and WebKit, `tests/coherence.js`, and for the engine and analytics the 2,000 seeded histories of `tests/r36.js` giving identical numbers before and after (since r53, but for what r53 changes on purpose: its PRs on lighter and deload days taken out, the coach compared as r53 changes it, and a history where a tagged lift counts in full counted and left to `tests/r53.js`; `tests/r53w.js` holds each of r53's differences from r52 to the rule that makes it).

1. **Toolchain and config (r49).** esbuild, TypeScript, `src/app/config.ts`, the version people see (2.0) apart from the build, the single-source and boundary checks, the ratchet. Done in r49.
2. **Pure math and data (r50).** The bottom layers, 109 declarations that read nothing but their arguments, each other and (for `uid` and `today`) the clock and a random number: `util.ts` (text, ids, dates, numbers, the sync hash), `units.ts` (units and plates), `library.ts` (muscles, joints, equipment, the exercise library and what an exercise is), `routines.ts` (the default plan and the ready-made routines) and `formulas.ts` (the 1RM estimate and its inverses, the working load, set counting, the time model and the thresholds behind trends and breaks). Moved as they were: `tests/moved.js` compares each with the same declaration in r49 after esbuild's printer, so types and layout are free and every expression and literal must match, and a one-value change fails it; it also holds every name the moved code uses to what it meant in r49 and allows nothing else at a moved module's top level (an independent review found five ways to change behaviour that passed a comparison of text alone, and each now fails). The bundle gained a "use strict" at its top: the modules ran in sloppy mode inside esbuild's wrapper, where ES modules are always strict. The pure functions that still read a setting or the log (the load step in the unit on screen, the analytics) wait for phase 3. Done in r50.
3. **State with one owner**, in two releases (V, 2026-10-17: six releases from here, grouped only where grouping adds no risk).
   - **3a (r51): the rest of the self-contained code, and one owner for the shared state.** Done in r51, as planned (Phase 3a in detail, docs/ARCHIVE.md).
   - **3b (r52): the engine and analytics take what they read as arguments.** Done in r52 (pull request #45, merged by V on 2026-10-18) as planned (Phase 3b in detail, docs/ARCHIVE.md), with what the building found after the plan. `suggest`, `IDX()` and the readers around them stop reaching for `state` and the settings and are passed them, so they become pure functions with unit tests of their own; `tests/r36.js` (2,000 seeded histories) proves every number unchanged.
   Between 3 and 4, **r53 is a behaviour release, not a phase**: V's rulings of 2026-10-18 and the audit's fixes, each change to moved code made through the move check's own `edits` (r53 in detail, docs/ARCHIVE.md). **r54 is one too**: the whole-app audit's fixes, made under the way of working V approved on 2026-10-18 (r54 in detail, docs/ARCHIVE.md).
4. **Storage and sync (r56), alone.** Done in r56 as planned (Phase 4 in detail, docs/ARCHIVE.md). Same storage keys, same sync documents, same key order: `tests/r56.js`, `tests/seams.js`, `tests/migration.js` and every baseline hold them to it. Nothing rides along: a fault across devices must have one suspect, and the log is the one thing that cannot be repaired afterwards.
5. **Screens (r57 to r60).** As components, two tabs a release: Settings and History (r57, built 2026-10-24), then Plan and Stats (r58), then Today (r59, with looking ahead in the week bar and the calendar, PENDING 329), and the session screen last, alone (r60, built 2026-10-25), since it is used mid-workout. The legacy script is deleted when it is empty.
6. **What was left (r62 and r63; V's go of 2026-10-25, PENDING 348 c, reordered 2026-10-26, PENDING 355).** After r60 the legacy script is 2,769 lines, about twice what r60 moved and 28% of r49's by size: the sheets, the exercise picker, the actions and events, import, the account flow, the screen host and start-up. In three releases rather than one, after r61 (the named numbers, normalize typed and New machine or gym): r62 the sheets and the exercise picker (the session screen and Today open them), r63 the actions, events, import and account flow, and the legacy script deleted, with the screens' hand-escaped markup (`drawLegacy`), and the sign-in and problem-report requests given a time limit (PENDING 306, 307, 309). `fx` stays: layer 3 (storage, sync, the update bar) may not import a screen, so the page is handed to it at start by `main.ts` (PENDING 358 A 2). Each was its own pull request with the same checks as phase 5, and `tests/personas.js` extended by each. Done: r62 and r63 are live (#59, #60). The larger exercise library (PENDING 325 b) moved after the hardening releases r64 and r65 (V, 2026-10-27: the r63 audit's fixes first, `PENDING.md`'s tracker).

**How these reach V (V, 2026-10-20: "finish fix validate verify optimize ... through to 59/60", without a preview check for each).** Each release is its own branch and pull request, built on the one before (r56 on r55.1, r57 on r56, and so on), each with its failing-first tests, a lifter-journey audit, one independent review and every suite green in Chromium and WebKit, and its pull request saying which one it follows. V merges them in order on GitHub's website; after each merge the next pull request's base is changed to `main`.


**The detail of each finished phase** (Phase 3a, Phase 3b, r53, r54 and Phase 4 in detail: what moved, how each was proved, what its reviews found) moved to `docs/ARCHIVE.md`, Architecture history, in r56.2, so this file holds the design, the rules and the numbers the checks read. A reference to one of those sections is to it there.

### Storage and sync as they stand (r56.1)

`normalize.ts` is the log as every build reads it; `storage.ts` the keys, the save on this device (`device`), the error log, Undo's steps (IndexedDB) and a log kept aside for another account (IndexedDB, `ironlog-aside`); `sync.ts` every write of the log, the one step that syncs (`cloudSync`), another tab, one workout open on two phones, and the account question. The account itself is its rows, one a record (`rowsync.ts` and the modules beside it; docs/RULES.md, R); the documents it was before 2.96 are read by the move of an old account alone (`rowsmove.ts`), and the code that saved in them went in 2.98. The rules in force, each in a comment where it lives: two tabs' logs join three ways against the last save both shared (`merge.ts`), a workout open on two phones set by set by row id; signing in to another account is settled before any sync by one rule, under a lock one tab holds at a time (`takeAccount`, `oneTab`); the sync notes describe the log on the phone, so they are never written while the log's save fails, nor over newer notes from another tab (`ep`, `saveMeta`, `onStorage`). V, 2026-10-24: a handful of users, each on the current build, so devices several builds apart and three phones on one workout are deferred, kept tracked in PENDING 337 (CLAUDE.md, How work is done 6).

### Phase 5 design (decided 2026-10-24, before r57)

The audit before the screens (PENDING 339 a to d) asked for three decisions before r57 sets the pattern every screen follows; V asked for the best judgement on them (2026-10-24).

1. **How a screen draws: lit-html,** pinned to one exact version in `package.json` and bundled into the page's one inline script by `scripts/join.js` (esbuild), the only package `src/app/` may import (`tests/hygiene.js`): no address loads it, so offline use and the Content Security Policy need nothing new, and its license ships in `LICENSES.txt`. It escapes every value by default (today safety rests on `esc` by hand and the escaping suite), updates only what changed, so a ticked set no longer redraws the session screen and its scroll and focus workarounds go, and needs no `eval`, so the Content Security Policy holds. A screen is a function of the state and `ui` that returns a template; one `render` puts the current tab's template in `#view`. A screen moves whole into `src/app/` in its release (layer 4), with its markup, its actions and its own typed part of `ui`.

   **As built in r57.** `view.ts` is the host: lit-html owns `#view` and draws every tab into it, a moved screen as its template (updated in place, so its elements, the field being typed in and its focus stay; a field's value is never replaced while it is being typed in, `fieldValue`), a legacy screen as its markup string, drawn fresh each time as innerHTML drew it (`drawLegacy`), so the moves that follow a legacy draw (`applySecOrder`, `applyHidden`, `openMain`, the drag lists) work on it as before. A moved screen places its sections itself, in the saved order with the hidden ones left out (`placed`), and opens them from `ui.folds` (`isOpen`, shared with the legacy script); a drag or an arrow key on one of its sections reads the new order, puts the section back where it was drawn, saves the order and draws the screen again, and a draw in the middle of a drag drops it, the section put back (`dragDrop`, from the page's teardown). The parts the moved screens share (`section`, `pageTitle`, `howLink`, `howText`, `tipButton`, `grip`, `tabFoot`, `labelTip`) draw the markup of the legacy helpers of the old names, which stay for the screens not moved yet and go with the last of them (r60); `tests/r57.js` holds History and Settings to r56.2's elements, attributes, field values and visible text. What History and Settings open or start elsewhere stays with that code, reached by the button's `data-act` as before, and moves with it: the sheets (the calendar, a past workout, import, backup text, the save kept aside, diagnostics, the guide, reports), the backup files, Install, Undo, demo data's Load, Edit and Do again (they start a workout), the account's own actions (sign in, sign out, delete), and the session's fill-in choice (`loadAsk`). The session's effects the moved screens call (`refreshEx`, `syncDraftPlan`, `unitWords`, the rest timer, the screen kept on) reach them through `fx` until the session screen moves (r60).
2. **One way to change the log:** typed actions in layer 3 (`act`), each doing, in order, the check, the Undo step, the change, the caches dropped, the save and the sync. The legacy script's direct writes, about 170 save calls and 41 hand-placed Undo steps, are replaced screen by screen as each moves, so by the end a change that skips Undo or the save cannot be written. r57 builds `act` (`src/app/act.ts`, with `toTrash`) and moves Settings and History onto it: `tests/hygiene.js` refuses a write to the log in a moved screen outside a function given to `act`, and a save, a saveSoon, a commit or an Undo step taken by hand; `tests/r57.js` reads every step on the page after each of their actions. An edit keeps no Undo step, as before r57 (Undo's button says edits are not undoable); `act` takes one where the action had one.
3. **One meaning each of best estimate, PR and usual** before Stats (r58) and the session screen (r60) are drawn on them: r56.2 made the best estimate one function everywhere (All-time bests') and a lifter's usual one rule for every day (PENDING 338); the PR notions (any, listed, announced) become two with Stats in r58. **As built in r58:** a PR is the counted one (`big`) on every screen that names one (Recent PRs, the counts, the recap, the toast and the row's mark, the Lifts chart, PR last time, Readiness), a heavier set that is not one Heaviest yet; the stall test alone reads any record (`progress`) as the lift having moved. Plan and Stats are drawn by `plan.ts`, `stats.ts` and `graphs.ts` as r57 drew them (`tests/r58.js` section 1); a drag on Plan ends in `plan.ts`, the dragged element put back where lit-html drew it (`dragDrop`) before the log changes, as a section's drag does since r57. **As built in r59:** Today is drawn by `today.ts` (with `week.ts`, `map.ts` and `calendar.ts`) as r58 drew it (`tests/r59.js` section 1), the week bar into `#wkbar` on every tab; the session screen, Today with a workout open, is the one screen still drawn from the legacy script's markup (r60). Today's fields keep what is typed through a draw, as the moved screens' do. three.js, which only the 3D body needs, loads at run time through `outside.ts`, the one module allowed to load code by address (`tests/hygiene.js`; since r66 it also loads the sign-up bot check's script, Cloudflare Turnstile, for `captcha.ts`, only when config.ts has its key); each address that fails is written to the error log with its own error, so `outside.ts` imports `storage.ts` and nothing else.

## The outside review (V, 2026-10-17), and the numbers the checks read

V brought two lists of engineering practice from another assistant (Gemini) and asked that every point that applies be in place, checked against the code rather than assumed. Each point was checked in the source. In place already: this file and CLAUDE.md as the rules every session reads, the plan written before the code, strict TypeScript with Prettier, every suite in Chromium, and in WebKit every one that opens a browser except the timing suite and, since r52, the engine run alone in Node (tests/run.js says why), on every pull request with `main` protected, `normalize()` validating every field of every load, import and cloud merge, the cloud settings validated at build (`scripts/build.js`), sync writing whole documents by id (so a repeat changes nothing) and retrying at 5, 15, 60 and 180 s through one queue, network buttons that ignore a second tap while busy and confirm sheets that close before they act, no `console` call anywhere, one structured log (time, area, build, the first lines of the stack, reset tokens cut out) that travels with a crash report, a teardown on every render for charts, drag lists and the tour, the rest timer's one interval stopped when the rest ends or is stopped, and the 3D renderer built once. Not taken, with the reason: Zod or another schema library (it would replace `normalize()`, whose key order and kept unknown fields sync depends on, for nothing it does not already check), OpenTelemetry (it needs a server collecting use of the app, which V tied to the privacy and legal work, item 192), React's patterns (there is no framework), and ESLint (the compiler options in `tsconfig.json` and the checks in `tests/hygiene.js` cover what it would add here).

**Added in r51, each a check that fails without it** (nothing a lifter sees changes):

1. **Types say only what is true**, read with the type checker, so an `any` is found where the word is not written: no name (a parameter, a variable, a destructured binding, any identifier read), call, await or property read in `src/app/` has a type that is any or holds any as a union member or a type argument (`any[]` from `Array.isArray` on an unknown, `Map<any, any>` from a bare `new Map()`, `any[]` from `Array(n)`), except an expression wrapped directly in a cast, which makes it explicit (`JSON.parse` is typed any). An any deeper inside an object's or a function's own type is beyond it. The other ways to tell TypeScript a type it cannot check count as casts: `as` (other than `as const`), a type predicate (`x is T`), and a parameter annotated where its contextual type is any, written in place as the callback (a `String.replace` callback's groups; typing one `unknown` hides nothing and is not counted; a named function passed instead is not read). A function, method or constructor declared without a body is refused: an overload's signature is not checked against the implementation (call signatures in an interface are not read). Every cast and every `!` (a non-null assertion, or a definite assignment such as `let x!: T`) has a comment naming it ("cast", or a `!` standing alone): on its own line, alone on the line above, or leading a statement that holds it. A cast whose written type names a type parameter of a declaration around it is refused, wherever in the type it is named (an object, a function, `keyof`, a conditional, a type argument) and through any alias, interface or `typeof` the type names, since one generic helper would turn any number of casts into calls the count never sees. The counts below are a ratchet, as the legacy script's size is: higher fails, and lower fails until the numbers are lowered, so a cast replaced by a real type stays replaced. Open types (an index signature, or a `Record` keyed by string, whose values are `unknown` or `any`), first found mostly on the shared state the untyped legacy script wrote, are counted the same way and close as their writers are typed (the legacy script is gone since r63; those left are in the modules). What a comment says, and whether one comment on a declaration rightly covers several casts in it, is review's to judge; the count shows any new one in the diff. The numbers were first set at 37, 24 and 6 and restated three times, in review, as the checker was made to see more: values typed any without the word became honest types (the import parser's regular-expression callbacks, `Array<string>(n)`, `new Map<string, ImpItem>()`, the copy of the default section order, `let rpe`), a generic cast became a plain return (`mergeDraft`, `trendW`), the definite assignment `let state!` began to count as a `!`, the twelve `Record<string, unknown>` as open types, the 30 hand-typed regular-expression groups and the two type predicates as casts, and the six `any[]` that `Array.isArray` leaves on an unknown became explained casts to `unknown[]`.

Casts: 49
Non-null assertions: 13
Open types: 8

**Comments say the reason, not the history (CA-4, 2.62).** A comment in `src/app/` names no tracker row, and a build only where the code still reads what that build saved or does (a field a build before r56.1 left out, the starter routine installs got before r29); the history behind a rule is `docs/ARCHIVE.md`'s. `tests/hygiene.js` refuses a tracker row in a comment and counts the builds named against the number below, which only falls, as the casts' does.

Builds named in comments: 67

Marks in r52's moved code (from baselines/r51.html): 1 casts, 2 non-null assertions
Marks in r56's moved code (from baselines/r55.html): 2 casts, 1 non-null assertions
r158 (3.0): 13 non-null assertions from 14: a target's words on a lift's card are the strip's (`workstrip.ts`), which reads the target only where the block has one, so `targetText` and its `!` went. Casts stay at 49: the eleven the new screens first carried (type predicates on a sheet, a page, a setting's key, a load field and a day; two lists cast to pairs; a `replace` callback's groups) each became a value of the type it claimed, found or made (`liveOf`, `pageOf`, `keyOf`, `ACCENTS` typed by the setting it keeps, `noteClean` reading its matches). Builds named in comments: 67 from 69, with the screens that named them.

r157 (2.98): 2 non-null assertions from 6 in r52's moved code, and 14 from 15: the load a workout is read by (`workLoad`, formulas.ts) is found in one pass with no null in it; the loads a lift has are one list (`Loads`, loadsteps.ts), read by every rule that picks one, so the seven roundings that each asserted a rack or a grid went, and so did the four readings of one workout (`triesOf`, nextload.ts, is the one).

r155 (2.97): 1 cast from 3 and 6 non-null assertions from 63 in r52's moved code, and 49 casts from 50: the next load is one module (`nextload.ts`) over the loads a lift can take, so the old rules' own reads of a grid and of a set went (NEW-500); the words of an ask are made in one place from its numbers (`askwords.ts`), so the engine's sentences and their loads read back went with them, the cases test what they read (`coreAskIn`), and a load's conversion takes a number and gives one (`inUnitIn`, `kgOfIn`). Looking back is six modules in place of the readings `analytics.ts` and `weeks.ts` each kept (NEW-501): `formulas.ts` the one score of a set, `trend.ts` a lift's one line and word, `prs.ts` and `bests.ts` what a set beat, `targets.ts` a muscle's week and what it is held to, over the plan as it is now, so no target is written into the log for a routine and the code that fitted, recorded and took them back is gone.
r144 (2.95): 63 non-null assertions from 64 in r52's moved code: kinStartIn's `set!`, gone when the start stopped saying the set it was read from (item 147, the start said as a guess).
r129 (2.80): 3 casts from 4 in r52's moved code: the log's map of exercises, its lookup now `exStoredIn` (the record as stored) beside `EXIn`, the lift as on the machine it is on (model.ts), counted with the code written since (Casts: 50 from 49); no cast added.
r73 (2.28): 8 open types from 9: a sync document's write typed as the document it is (`CloudDoc`, store.ts) where the store's `set` took any record. 1 non-null assertion from 2 in r56's moved code: the device id `takeLease` asserted, gone with the lease the backend never had (2.27-F1).
r119 (2.73): 66 non-null assertions from 67 in r52's moved code: kinStartIn's `set!.w` and `set!.r`, read once through the set it chose (`s0`), when the set's unit joined its load (the unit is stored).
r105 (2.59): 4 casts from 6 and 67 non-null assertions from 68 in r52's moved code: a lift's usual effort (`rirUsualIn`, setread.ts) read as of a workout's day (RC-3), its two `Object.create(null)` records cast to the maps they made became typed `Map`s, and the `!` on its median went with the null the median can now give back.
r76 (2.30): 68 non-null assertions from 71 in r52's moved code: the three `at!` of progStepIn's rack branch, gone when the rack and the rack read from its spacing are asked through one list of loads (`loadsForIn`, RC-1).
r116 (2.70): 21 non-null assertions from 22: the merge's `a!` on two copies with one fingerprint, gone when both are tested as there before the two are read as one, copies that differ only in the machine names the app kept being one (`oneCopy`, merge.ts).
r81 (2.35): 22 non-null assertions from 23: the import's two `ss.items.get(ex)!` replaced by the item held in a variable when it is read or made (`impFromTable`, R81-3), one of which the fix had added.
r72: 71 non-null assertions from 72 in r52's moved code: `all!` in suggestCoreIn's never-loaded test, read as `(all || [])` once it moved above the hold's case (R72-6).

r66: 49 casts from 48: the rows of pictures' bytes read back from IndexedDB (`picRowsRead` in storage.ts, PENDING 373), whose request is typed any, read as unknown as Undo's and the kept-aside log's are.

Restated in r56 (the move of storage and sync): 85 casts from 76, each explained where it stands: the four readers through which every raw value is read (`rec`, `arr` and `parseJson` in `records.ts`, `spread` in `normalize.ts`), the two error events' payloads (`storageStart`, typed any by the browser's own types), and the three fields of the sync notes read as they were saved (`notesIn` in `sync.ts`), which go when r56.1 checks every entry of the notes (PENDING 305); 26 non-null assertions from 25 (`fx`, set at start as `state` is); 16 open types from 18 (`cloud`'s three `Record<string, unknown>` and its index signature typed, `Rec` added). The 4 casts and 2 `!` in the code r56 moved: `normalize`'s result typed as the State it builds field by field and an exercise's muscles read as the list the build above made them, `plainTemplate`'s routine given to `routineSig` under its try, `undoRestore`'s IndexedDB result typed any by the browser, the starter routine's template that always exists, and the device id set before any sync. A `!` on a value typed any (an `IDBRequest`'s result) is read through a cast to unknown, as `JSON.parse` is.

r63: 11 open types from 14: the account (`acct`) typed, its user `AcctUser`, with no index signature, the wait for a new account's email (`acctWait`, with its own) replaced by account.ts's typed state, and `ui`'s index signature closed, the nine fields the legacy script added through it each typed. 86 casts from 85: the page's history entry (`histState` in `page.ts`), typed any by the browser, read as unknown and checked where it is used, as `JSON.parse` is.

r65: 85 casts from 86, util.ts's `esc` gone, which nothing read (the r63 audit's A-10; `tests/hygiene.js` now counts a name read off the hook, a bundle or a list of names, not one in a comment or a suite's own helper). Then 48 from 85, and 6 from 21 in r52's moved code, with 23 non-null assertions from 26 and 73 from 76 there (the audit's A-8, 2026-10-27; each cast was first taken out alone and the checker run without it, then the ones it needed were read again for a typed way to say the same): a value that may be absent read with `Number`, which reads it exactly as `+` or a comparison did, instead of a cast (`loadOfIn`, `prLoadIn`, `tonnageIn`, `isWork`, `repFloor`, the gym's numbers and fine steps, `effTarget`, `targetText`, `overSets`, `paceRatiosIn`, the coach's climbing reserve, `clampN`), a test TypeScript follows in place of a cast and its `!` (`impSerial`, a stack's step, an exercise's own bar, `fixId`, `numOr`), a stored list read through `arr` rather than cast in place (`legacyBody`, the gym's dumbbells and plates, `canon`, a target's reps, the profile's focus muscles), an object's fields through `rec` (`canon`), the profile's goal, experience and days taken from the table entry they equal, a pattern looked up with `some` (`exJoints`, `autoCompound`), the focus muscles' and a rack's gaps' types left to TypeScript, two dates subtracted by their time values (`daysBetween`), and a plan's rest read as the number it is typed (`blockRest`). 9 open types from 11: `ui.folds` and `ui.rng` typed, open sections as booleans and chart ranges as their keys. Each cast left either holds code TypeScript cannot follow (a type predicate, a document's shape, the hand-typed groups of a regular expression, the import's blank cells read as 0, an estimate known to be there) or turns a value typed any into unknown (`JSON.parse`, `Object.create`, the browser's events, `Array.isArray` on an unknown), which `tests/hygiene.js` requires.

r60: 14 open types from 16: `cleanTgt` returns a `Target`, and the plan of a session's block is typed where `normalize` builds it, the block itself checked against `DraftBlock` (`satisfies`), so a field the session screen reads without a check of its own is one the compiler sees written.

A mark counts against the move that moved its declaration, edited or not: 86 non-null assertions when r52 moved them, 85 since r53's edit of `recentLighterIn` took one out, 77 since r54's snap of a suggestion onto the step in the unit on screen (`snapUnitIn`, now `unitSnap` beside it) reads its loads with `inUnitIn` and `kgOfIn`, the conversions of a number, where `toDIn` and `fromDIn` needed a `!` to say a number gives a number, 76 since r64's PR scorer (`prBestOf`, analytics.ts) reads a session's band only where it has one, where the index's own copy said so with a `!`; 22 casts when r52 moved them, 21 since r54's `loadFloorIn`, which took the empty-bar test out of `lighterLoadIn`, reads a lift with no bar of its own as 0 (`?? 0`) where the cast said an absent bar compares false.

Engine coverage, lines run by tests/engine.js: breaks 100%, model 100%, units 100%, routines 92.8%, gym 100%, format 85.3%, loads 100%, logindex 100%, time 100%, weeks 100%, coach 100%, engine 100%, plans 100%, pick 100%, setread 100%, usual 100%, judge 100%, nextload 100%, prs 100%, trend 100%, targets 100%, formulas 100%, bests 100%, loadsteps 100%, oddloads 100%, lines 100%, planmax 100%, lineasks 100%, linewords 100%, adjust 100%, askwords 100%, rowask 100%, due 100%, goals 100%, rewards 100%

2. **Outside addresses, library versions and the font faces are defined once**, in `src/app/config.ts`: the Chart.js, SortableJS and three.js versions and the CDN addresses, the two faces and their weights, the fonts style sheet and its two origins, and the password check's origin. The markup and style sheet read them through `scripts/join.js`'s placeholders (a list only as a script array's items), `scripts/build.js` for its replacements, its fonts, its Content Security Policy and its license list, `scripts/cloud-supabase.js` through the build's placeholders, and the test fixtures directly. Each version equals the one `package.json` pins. `tests/hygiene.js` fails on any of them typed anywhere else in `src/`, `scripts/` (every script, not a list) or `tests/`, including a library's name with the first two parts of its version, and on any other outside address in `src/` or `scripts/` (https, http, wss or written from //) that is not config's or listed below with the phase that moves it. It reads the text as written and with a pattern's `\.` and `\/` undone (`https:\/\/api\.pwnedpasswords\.com` is the address), config's hosts with or without a scheme, faces in any case and the weights as a list of numbers in any spelling; other disguises (`[.]`, `\x2e`, a face written with hyphens) and anything assembled from pieces at run time are beyond a search of the text and are review's to catch.

Addresses waiting for their phase: none

3. **An error handled in a module is logged, or carries a comment.** Every `catch` block in `src/app/`, and every handler given to a promise (`.catch(fn)`, `["catch"](fn)`, the second function of `.then`), ends in a throw (its own last statement, so not a throw that only sometimes runs or one in a nested function), logs the error (a statement of its own calling `log`, the error log in `storage.ts`, since r56, when `log` moved: not one in a nested function or that only sometimes runs) or holds a comment of its own (not one inside a function nested in it), read from the syntax tree, saying why the error is expected and what the fallback is; a handler must be written in place, so it can be read (one reached through `.call` or `.bind` is not read, and `cq`'s second handler is written out for it), and a `finally` may not return, break or continue, which would drop an error in flight. Whether the comment says why is review's to judge. Until r56 a module could not log, and the rule was a throw or a comment.
4. **Nothing builds up as the screens redraw** (`tests/cleanup.js`): through eight rounds of every tab, a session, a sheet and the 3D body, the live charts equal the charts on screen, the live drag lists equal the lists on screen after the first round and the last, intervals do not accumulate, the 3D body settles (ready or failed, never left loading) and makes one WebGL context.
5. **The tab bar on iOS 26's home-screen app** (testers' iPhones, 2026-10-17: the bar rises and the page shrinks just tapping through the tabs, on History, Settings and sometimes Plan): the installed app holds every page to at least the screen's height, so iOS 26's shorter viewport for a page shorter than the screen should not begin (src/02-style.css; `tests/ios-bar.js` holds the rule's text, scope and value; the page is r50's plus exactly that rule at its anchor, `tests/moved.js`). Heights measured in the third review, in Chromium at 390 px wide: Plan about 780 px; Today 860 to 920; Stats about 890 empty and 1,050 with sessions; History 450 to 530 with an empty log, about 800 at three sessions, 1,340 at ten and 2,500 at 44; Settings 1,047. iPhone screens are 844 to 956 points tall. So with a real log, Plan is shorter than every current iPhone and Today than the larger ones, while History and Settings are taller. The reading that fits the report is a short viewport begun on Plan (the tab before Stats, History and Settings) that carries over; it is a reading, not a proof. Once r51 was live, the testers confirmed the bar stays on the bottom edge (V, 2026-10-17 20:48), which no browser here could show.

An independent review of these checks found holes in each, every one shown passing a planted violation: the catch check read comments by text (a `//` in a pattern passed), "no `any`" read only the written word (it first measured 34 parameters and calls typed any; the check as finally written finds 84 values on 25 lines of that code), a generic helper or a definite `!` slipped past the cast count, `Record<string, unknown>` was not an open type, the address check read a fixed list of scripts and https only and missed weights, partial versions and the test fixtures, the build's fonts guard had narrowed to `<link>` tags (an `@import` passed), and a list placeholder could be filled anywhere. A second review, of those fixes, found more: the address check still passed the fixture lines it replaced (escaped, lower case or numbers), the type check missed destructured bindings, an `await`, hand-typed callback parameters, type predicates, overloads and a type alias for a type parameter, the page check held the added text but not where it sat (moved into a comment, it dropped a rule and still matched), the list placeholder passed in a string or a comment inside its brackets, the catch rule missed a named handler, `.then`'s second function, `["catch"]`, a conditional throw and a return in `finally`, and the stated cause of the tab bar did not fit Settings. A third review, of those fixes, found the type checks still blind to any inside a type argument (20 such values) and to a type parameter inside an object, a function, `keyof` or a conditional, a constructor overload passing, a break in `finally`, a comment in a nested function counting for its catch, config's hosts written without a scheme, CSS escapes beyond a backslash in the build's fonts guard, a list placeholder as a property key or in a template, doc sentences claiming more than the checks do, and History measured shorter than the screen only for an almost empty log, which undid the account of the tab bar. Each is closed as written above, the GitHub address in the Inbox's ticket test that the stricter check found is listed with its phase, and every probe was replayed to a failure; what remains beyond a check is said in each item.

**Placed in the phase whose code they change**, each with the check that holds it (PENDING 305 to 308, all built: 305 and 308 in r56.1, 306 and 307 in r63; written as placed):

- Phase 3b: the engine and the analytics index, once pure, run in Node against the modules themselves (`tests/engine.js`), with coverage measured per module and held by a ratchet, as every module that changes afterwards does (the unit suites today run 80 checks on the math and analytics in the page).
- Phase 4 (305), for r56.1: one storage module reads every stored value, each key through a typed check of every entry (today the sync bookkeeping, `cloud.meta`, `cloud.editAt` and `cloud.last`, is checked only at the top level and read as it was saved, the sign-up marker's time is read as it is, and the error log's entries are not checked at all; the log and the demo settings kept aside go through `normalize()`); `tests/hygiene.js` then fails on `localStorage` or a parse of stored text anywhere else. `log` moved in r56, and with it rule 3 reads as above.
- Phase 4 (308, from the second review): a session's start time is kept if it is any positive number, so a damaged save can show "Invalid Date" in History; `normalize()` keeps only a time a Date can hold, with the storage code.
- Phase 4 and 5 (307): the sync status becomes one typed set of states with one function that moves between them; the account flow (sign in, create, waiting for the email, the code) becomes one typed set of states in place of the `busy`, `coding` and timer flags that can contradict each other; the account errors' `code` values become one typed list; and the open types close as their writers move (the ratchet above).
- With the menu's sheets in phase 5 (306, and an SQL step for V): a problem report gets a time limit, so Sending cannot hang, and a key made on the phone with a unique column in the table, so a retry after a lost reply does not make a second report and a second ticket.

**What no test guards, by design:** the checks themselves. The tables in `tests/hygiene.js` (`EXPECT`, `GLOBALS`), the layer list and the counts in this file, the pinned hashes in `tests/dist-page.json` and `baselines/SHA256SUMS`, `scripts/scope.js` (whose name resolution `tests/hygiene.js` relies on), `scripts/join.js`, `scripts/build.js`, `tests/run.js` and the workflow can each be edited to admit a change, and only review of the pull request catches that. That is the standard answer: a check cannot guard its own text. `main` is protected (`OWNER.md` B6, done 2026-10-15): a merge needs a pull request and the `test` check green, so that review is where every such edit is seen.



## Rules (each enforced by a test, not by memory)

- Code that moves or changes is held by the behaviour suites, the screens' checks against each other (`tests/coherence.js`) and the type checker, and a change in behaviour gets a suite that fails on the build before it (since r54, V, PENDING 316). Through r53, `tests/moved.js` held every moved declaration to the build its phase started from, token for token, and the legacy script left behind to the baseline's, statement for statement; what it proved stays proved, and it was retired with r54.
- Moved code existed once, until the legacy script was deleted in r63: no legacy declaration took a module export's name, every export it used was imported, every import was used, and every name it read without declaring or importing was a browser or JavaScript global (`tests/hygiene.js`, r50 to r62).

- A value that names, identifies or configures the app is defined once, in `src/app/config.ts`, and read everywhere else. `tests/hygiene.js` fails on the name, the site address, a build id or the storage id typed anywhere else, in code or markup.
- `src/app/` imports only `src/app/` and lit-html, pinned exactly and bundled (r57). No module but `main.ts` runs a statement as it is imported (r63).
- `src/` holds no script outside `src/app/` (r63: the legacy script is gone, and one put back would be code no check reads).
- Types say only what is true: no value in `src/app/` has a type that is any or holds it as a union member or type argument, by the type checker (within the reach item 1 of The outside review states); every cast and `!` has a comment naming it, and no cast's written type names a type parameter around it; the casts, `!` and open types only fall in number (the ratchet in The outside review); every `catch` in a module throws or carries a comment (`tests/hygiene.js`).
- Outside addresses, library versions, the font faces and their weights are config's, like the name, in the source, the scripts and the test fixtures; no other outside address is in the source (`tests/hygiene.js`; until r63 one could wait in the legacy script, on The outside review's list, now empty).
- Nothing a screen sets up outlives the render that drew it: charts, drag lists, intervals and the 3D body's one WebGL context (`tests/cleanup.js`).
- Storage keys keep "ironlog" whatever the app is called: they are built from `STORAGE_ID`, an identifier that never changes, since renaming it would leave saved logs behind. `tests/r49.js` holds the keys to their exact values.
- Moving code changes no behaviour: the suites and the coherence checks say so before a release is merged, every suite unedited (CL-1, 2.39); `tests/engine.js` runs the engine alone in Node against the page's answers, its lines run a ratchet above. The comparisons of whole builds that proved the moves of r36, r52 and r53 (`tests/r36.js`, `tests/r52.js`, `tests/r53w.js`) compared only old builds by then and were retired in 2.40 (CL-3, docs/ARCHIVE.md).
- The engine and the analytics read the log, the date and their caches only through the model they are given, all the way down: no clock, randomness, store, live model, page global or changing module value but the listed date formatters (`tests/hygiene.js`, rule 6). The code is read as written: `Date` only as `new Date(a date)`, `Date.UTC` or `Date.parse`, `Math` never as a value or `random`, no global read by a computed name, a formatter's `format` only called with a date written in place and never taken as a value, no module value written by name or by Object's own writers (`assign`, `defineProperty`, `defineProperties`, `setPrototypeOf`), and none made at load by running a function, whose closure could keep state. A value undefined only when it runs, a write through a local alias and a read built by reflection are beyond a reading of the code: `tests/engine.js` runs the engine with every module table frozen and the log watched for any attempt to change it, and review reads the rest. A function whose first parameter is `M` is read as one taking the model, and held to this rule with all it reaches.

## The module map

Written by `node scripts/inventory.js` from the code; `tests/hygiene.js` fails a build where it differs.

<!-- generated by scripts/inventory.js: do not edit by hand -->

172 modules, 69,729 lines of TypeScript.

| Layer | Module | Lines | Exports | What it is for (its opening comment) |
|---|---|---|---|---|
| 0 | `config.ts` | 181 | 37 | The values that name and identify the app, each defined once. |
| 0 | `types.ts` | 806 | 52 | The shapes of the log's records that the modules read, as normalize() writes them. |
| 1 | `breaks.ts` | 121 | 12 | Breaks (V, 2026-12-06 and 12-07: "one clear button that comprehensively takes care of the rest"). |
| 1 | `days.ts` | 103 | 12 | What Plan does to a routine's days. |
| 1 | `formulas.ts` | 480 | 67 | The numbers the engine and the analytics share. |
| 1 | `gym.ts` | 429 | 19 | Your gym. |
| 1 | `layout.ts` | 275 | 30 | Which sections each tab has, in what order, and the choices that shape the screens. |
| 1 | `library.ts` | 1028 | 61 | The reference data about exercises and the body. |
| 1 | `machines.ts` | 176 | 13 | A machine, cable or Smith lift's exercise in a session names the machine it was done on by a key (`mc`, read by machineKeys). |
| 1 | `md5.ts` | 81 | 1 | MD5 of a text, as the account's rows keep one of each copy (SUPABASE.md, Part 8: the `sum` column, which the database works out itself). |
| 1 | `messages.ts` | 1189 | 6 | Every message the app raises under the top bar, declared once (master plan, Change 7; V's items 2, 9, 22, 77). |
| 1 | `model.ts` | 1048 | 88 | The model the engine and the analytics read (ARCHITECTURE.md). |
| 1 | `profile.ts` | 106 | 12 | Your training. |
| 1 | `records.ts` | 344 | 28 | What a stored record may hold. |
| 1 | `routines.ts` | 880 | 58 | Routines as data. |
| 1 | `setkinds.ts` | 77 | 14 | What each kind of set counts toward, in one table. |
| 1 | `units.ts` | 256 | 34 | Units and the plates a gym has. |
| 1 | `util.ts` | 284 | 47 | General helpers with no knowledge of training. |
| 2a | `bests.ts` | 166 | 8 | A lift's bests. |
| 2a | `due.ts` | 647 | 19 | What is due, and what each day was. |
| 2a | `format.ts` | 237 | 32 | Words and numbers as the screens and the engine's sentences say them. |
| 2a | `goals.ts` | 95 | 4 | Lift goals. |
| 2a | `judge.ts` | 86 | 3 | Whether a workout reached what the app asked of a lift. |
| 2a | `loads.ts` | 146 | 15 | What a load number means, in words. |
| 2a | `logindex.ts` | 1222 | 20 | The index of the log (IDXIn). |
| 2a | `prs.ts` | 243 | 7 | What a PR is called, and the PR scorer. |
| 2a | `session.ts` | 693 | 46 | A session in progress. |
| 2a | `setread.ts` | 422 | 20 | Reading a set. |
| 2a | `time.ts` | 129 | 4 | How long a session takes. |
| 2a | `trend.ts` | 321 | 14 | Which way a lift is going. |
| 2a | `usual.ts` | 249 | 7 | A lift's usual (V's one rule). |
| 2b | `adjust.ts` | 117 | 2 | Adjusting the next sets in a session. |
| 2b | `askwords.ts` | 457 | 9 | The words of what the app asks of a lift. |
| 2b | `engine.ts` | 1125 | 13 | The load engine. |
| 2b | `lineasks.ts` | 417 | 12 | What each line of a lift's sets is asked, before a workout and during it. |
| 2b | `lines.ts` | 278 | 26 | Plans with more than one kind of set, weeks and percentages. |
| 2b | `linewords.ts` | 258 | 13 | The words of a plan of more than one kind of set, weeks or percentages. |
| 2b | `loadsteps.ts` | 561 | 14 | The loads a lift has. |
| 2b | `nextload.ts` | 527 | 32 | The next load of a lift, and the load of the sets left in a workout. |
| 2b | `oddloads.ts` | 290 | 14 | Loads and reps far off. |
| 2b | `planmax.ts` | 243 | 3 | Which week of a lift's plan comes next, and what its training max is now (V, 2026-12-27; the rules are lines.ts's). |
| 2b | `rowask.ts` | 216 | 3 | What each set of a workout is asked, as its row shows it in gray. |
| 2b | `setplan.ts` | 130 | 18 | How Plan changes a lift's sets. |
| 2c | `charts.ts` | 40 | 5 | Chart windows. |
| 2c | `rewards.ts` | 341 | 8 | Rewards. |
| 2c | `targets.ts` | 170 | 16 | A muscle's weekly target, and whether a week's sets meet it. |
| 2c | `weeks.ts` | 1229 | 42 | The week as the screens count it. |
| 2d | `coach.ts` | 883 | 24 | What the analytics tell the lifter. |
| 2d | `importing.ts` | 1456 | 22 | Importing workouts. |
| 2d | `pick.ts` | 920 | 15 | Pick for me, Limited equipment, Swap's closest matches and Short on time, as functions of the model. |
| 2d | `plans.ts` | 359 | 7 | The plan a lift is done at, read with the analytics, and Finish's offer to change the routine (from routines.ts: under the analytics, it could read a lift's own sessions only from the records, by their labels, so a session the analytics read as done lighter, or short of its usual, set a lift's plan there). |
| 3 | `act.ts` | 664 | 7 | The one way to change the log (ARCHITECTURE.md). |
| 3 | `chunks.ts` | 180 | 14 | How the log splits into sync documents. |
| 3 | `edits.ts` | 281 | 10 | What changed on this phone, and when. |
| 3 | `errlog.ts` | 128 | 3 | The app's own error log in the account (SUPABASE.md Part 9). |
| 3 | `firstjoin.ts` | 211 | 3 | The join of two logs a first sign-in makes, and of a log kept aside for an account with the log here. |
| 3 | `gate.ts` | 149 | 8 | One copy of the app does account work at a time, through one gate. |
| 3 | `live.ts` | 504 | 219 | The model the app runs on (ARCHITECTURE.md). |
| 3 | `logstore.ts` | 997 | 21 | The log kept on this phone. |
| 3 | `merge.ts` | 634 | 15 | Record fingerprints and the three-way merge. |
| 3 | `modals.ts` | 351 | 18 | The open sheet. |
| 3 | `normalize.ts` | 2086 | 18 | The log as every build reads it. |
| 3 | `park.ts` | 178 | 8 | A workout in progress set aside (V, 2026-11-08: "go back and retroactively fix a prior workout first"). |
| 3 | `photo.ts` | 184 | 12 | The profile photo, the account's. |
| 3 | `pics.ts` | 355 | 9 | Pictures on notes. |
| 3 | `providers.ts` | 158 | 11 | The services the build's account script provides (scripts/cloud-supabase.js). |
| 3 | `region.ts` | 17 | 1 | Where the phone is from, as far as its language says, for what a new install starts with. |
| 3 | `rows.ts` | 32 | 3 | The account's rows as the screens and the problem reports see them. |
| 3 | `rowsapply.ts` | 151 | 7 | Rows back into the log. |
| 3 | `rowslog.ts` | 82 | 5 | The log as the account's rows hold it, record by record. |
| 3 | `rowsmove.ts` | 189 | 1 | How an account is saved, settled before anything of it is read or written. |
| 3 | `rowsnotes.ts` | 586 | 46 | What this phone knows of the account's rows. |
| 3 | `rowsread.ts` | 396 | 19 | The account as the rows' sync reads it. |
| 3 | `rowsrule.ts` | 100 | 5 | The one rule for which copy of a record stands, wherever two copies of it meet once the rows decide. |
| 3 | `rowsync.ts` | 1692 | 5 | The account's rows decide its log (the second phase). |
| 3 | `save.ts` | 161 | 9 | The save of the log on this phone. |
| 3 | `storage.ts` | 1345 | 72 | The save on this device. |
| 3 | `store.ts` | 490 | 24 | The app's shared state, owned here. |
| 3 | `sync.ts` | 1473 | 21 | Saving the log, and the account's copy of it. |
| 3 | `syncnotes.ts` | 328 | 20 | The sync notes on this phone. |
| 3 | `timing.ts` | 18 | 3 | How long the app takes on the lifter's own phone (V's ok of 2026-12-20 to the timing line, kept back until then). |
| 3 | `twoplaces.ts` | 201 | 6 | One workout in two places. |
| 4 | `account.ts` | 799 | 8 | The account flow. |
| 4 | `actsapp.ts` | 613 | 4 | The app's own taps. |
| 4 | `actsbreak.ts` | 286 | 2 | Take a Break's taps. |
| 4 | `actslift.ts` | 737 | 1 | A lift's sheets inside a session and the log's smaller entries. |
| 4 | `actspick.ts` | 900 | 5 | The exercise picker's choice and the exercise editor. |
| 4 | `actsroutine.ts` | 556 | 4 | Routines' taps. |
| 4 | `actsstart.ts` | 696 | 1 | Starting a session, and the ways to one. |
| 4 | `body.ts` | 344 | 5 | The body on Today. |
| 4 | `bwnudge.ts` | 143 | 14 | Bodyweight, asked for where it matters. |
| 4 | `calendar.ts` | 106 | 6 | The month calendar. |
| 4 | `captcha.ts` | 129 | 4 | The sign-up bot check (V: "stop bots signing up"). |
| 4 | `change.ts` | 169 | 6 | The coach's one change, as Stats opens with it and Today's Coach says it. |
| 4 | `demo.ts` | 370 | 2 | Demo data. |
| 4 | `display.ts` | 913 | 72 | Words and numbers more than one screen shows, imported by every screen that shows them, so each is said one way. |
| 4 | `editsections.ts` | 208 | 5 | What each tab shows and in what order. |
| 4 | `effort.ts` | 53 | 6 | The effort scale the lifter enters and reads effort in, with the Guide that names its ranges. |
| 4 | `env.ts` | 71 | 4 | Where this copy of the app runs. |
| 4 | `events.ts` | 448 | 3 | The page's listeners and its actions by data-act. |
| 4 | `feedback.ts` | 47 | 8 | Problem reports. |
| 4 | `fileout.ts` | 46 | 1 | A file handed to the lifter, the best way this browser allows. |
| 4 | `finishsheet.ts` | 177 | 2 | "Complete Workout". |
| 4 | `firstpage.ts` | 214 | 7 | The first pages, which a new install opens on instead of Today. |
| 4 | `folds.ts` | 50 | 4 | Which sections are open. |
| 4 | `frame.ts` | 261 | 12 | The screen frame. |
| 4 | `graphs.ts` | 1080 | 5 | Stats' charts. |
| 4 | `guide.ts` | 325 | 1 | The Guide. |
| 4 | `history.ts` | 512 | 5 | History. |
| 4 | `icons.ts` | 88 | 21 | The logo and the small icons drawn in markup. |
| 4 | `importflow.ts` | 1194 | 7 | Importing workouts (V's ask of 2026-09-28). |
| 4 | `liftload.ts` | 101 | 3 | What a lift's load goes by, set in one place and drawn the same wherever it is. |
| 4 | `liftpage.ts` | 537 | 3 | A lift's own page, opened from its name wherever it is shown. |
| 4 | `liftview.ts` | 209 | 13 | What a lift's own page shows of it. |
| 4 | `map.ts` | 941 | 12 | The muscle map. |
| 4 | `marks.ts` | 44 | 3 | The names of buttons and screens inside the app's own words are bold, so "Tap **Finish**" reads as the button and not as a word (V, 2026-11-25: bold, over quotes). |
| 4 | `musclepage.ts` | 114 | 1 | A muscle's own page, opened from its bar in Stats, the muscle map or a weak spot. |
| 4 | `news.ts` | 15 | 1 | What this version changed, for "What's New" (Settings, "More"). |
| 4 | `notepics.ts` | 174 | 5 | Pictures on a workout's notes. |
| 4 | `notices.ts` | 319 | 5 | Today's messages. |
| 4 | `outside.ts` | 51 | 2 | A library loaded at run time from an address. |
| 4 | `page.ts` | 705 | 27 | The page. |
| 4 | `pagedrag.ts` | 145 | 7 | A drag of things taller than the screen. |
| 4 | `plan.ts` | 499 | 8 | Plan. |
| 4 | `planlines.ts` | 647 | 8 | A lift's sets in Plan, opened (V, 2026-12-27). |
| 4 | `recap.ts` | 431 | 3 | The recap. |
| 4 | `report.ts` | 474 | 7 | Problem reports. |
| 4 | `rewardspage.ts` | 170 | 3 | Rewards. |
| 4 | `screens.ts` | 384 | 4 | The page's draw. |
| 4 | `setdata.ts` | 546 | 6 | Settings, "Your Data", "Help" and "More". |
| 4 | `setextras.ts` | 208 | 7 | A set's partials, and its two sides on a lift done one side at a time. |
| 4 | `setgym.ts` | 379 | 4 | Settings, "Your Gym". |
| 4 | `setrows.ts` | 317 | 11 | One setting, one row. |
| 4 | `settings.ts` | 413 | 6 | Settings. |
| 4 | `settraining.ts` | 425 | 7 | Settings, "You". |
| 4 | `sheets.ts` | 31 | 2 | The page's sheet layer. |
| 4 | `sheetsaccount.ts` | 237 | 5 | The account's sheets. |
| 4 | `sheetsapp.ts` | 102 | 3 | The app's own sheets. |
| 4 | `sheetsbreak.ts` | 226 | 4 | Take a Break (V, 2026-12-06 and 12-07). |
| 4 | `sheetsday.ts` | 268 | 4 | The sheets of a day. |
| 4 | `sheetsexercise.ts` | 118 | 3 | The sheets of an exercise in the library. |
| 4 | `sheetsimport.ts` | 190 | 1 | The import sheet. |
| 4 | `sheetslibrary.ts` | 258 | 9 | The exercise library, one list wherever a lift is picked. |
| 4 | `sheetslift.ts` | 409 | 15 | The sheets of one lift. |
| 4 | `sheetsmisc.ts` | 44 | 4 | The sheets that ask one thing. |
| 4 | `sheetspicker.ts` | 112 | 4 | The sheets that choose. |
| 4 | `sheetsplan.ts` | 368 | 15 | The sheets of the plan. |
| 4 | `startfail.ts` | 57 | 1 | A start that fails part way, on a browser that throws at something the app needs or a save it cannot get past, left an empty page. |
| 4 | `stats.ts` | 312 | 2 | Stats. |
| 4 | `statsbody.ts` | 111 | 3 | Stats' Body. |
| 4 | `statsmuscles.ts` | 183 | 3 | Stats' Muscles. |
| 4 | `statsrecords.ts` | 159 | 3 | Stats' Records. |
| 4 | `statsweeks.ts` | 267 | 3 | Stats' Consistency. |
| 4 | `timer.ts` | 339 | 13 | The rest timer and the screen kept on. |
| 4 | `tips.ts` | 219 | 2 | The tips. |
| 4 | `toast.ts` | 345 | 10 | The toast. |
| 4 | `today.ts` | 242 | 2 | Today. |
| 4 | `todaycard.ts` | 358 | 7 | Today's card. |
| 4 | `update.ts` | 70 | 3 | The update bar (standalone app only). |
| 4 | `view.ts` | 640 | 45 | How the screens draw (ARCHITECTURE.md). |
| 4 | `volume.ts` | 131 | 5 | Weekly sets a muscle, as Plan and Stats draw them. |
| 4 | `week.ts` | 474 | 7 | The week. |
| 4 | `workdrag.ts` | 59 | 1 | An exercise of the session dragged by its handle (from workout.ts), as every tall thing on a page is (pagedrag.ts), and the order kept through act (moveCard). |
| 4 | `workfields.ts` | 545 | 4 | The session screen's fields. |
| 4 | `workfinish.ts` | 477 | 7 | Finish and save (from workout.ts). |
| 4 | `workmenu.ts` | 177 | 5 | The "Workout" menu. |
| 4 | `workout.ts` | 741 | 7 | The session screen (ARCHITECTURE.md). |
| 4 | `worksets.ts` | 2159 | 91 | The session in progress, set by set (from workout.ts). |
| 4 | `workstate.ts` | 280 | 28 | The session screen's state between draws (from workout.ts). |
| 4 | `workstrip.ts` | 191 | 2 | The strip over a lift's sets in a workout. |
| 4 | `worktaps.ts` | 1004 | 6 | The session screen's taps. |
| 5 | `main.ts` | 1185 | 0 | The page's start. |

<!-- end of the generated part -->
