# What the outside reviews said, and what became of each point

V relayed six critiques from other chats on 2026-12-20 and 21, one of 2.96 on 2026-12-25, three of 2.97 on 2026-12-26, and a check of the live app against a lifter's
log on 2026-12-22. Each point was checked against the code, then done,
placed in a release, given to V to decide, or not taken, with why. A new critique is added here the day it comes, one
line a point. The work itself stays in PENDING.md; this says only where each point went.

## Rules, tests and reviews (2026-12-20)

| Point | Where it stands |
|---|---|
| Rules should be automatic checks, not prose | Done. Words: `tests/wording.js`. One source for each name, address, version and number: `tests/hygiene.js` 4 and 7. Tests that test nothing: `scripts/mutate.js` weekly, and the `trust` job on every pull request |
| Generated inputs for kg and lb and for targets | Partly. `tests/fuzz.js` and `tests/rows.js` generate logs and histories; the units and the targets have none. 2.99, NEW-379 |
| A finding counts only with a reproduction | Done. CLAUDE.md, Check-ins and rules 10 and 11 |
| Test in the iPhone's browser engine, at phone size | Done. Every suite runs in WebKit too |
| Contrast and a speed budget | Done for both: `tests/design.js` (AA contrast), `tests/perf.js` (ceilings at three years of training), and timings from V's own phone in Diagnostics. Screen readers, the phone's text size and reduced motion: 3.1, NEW-353 |
| Prove one account can't read another's rows | Done. On Postgres 15 and 17 and on the real test project, every pull request |
| Code scanning, an update bot, secret scanning | The first two run. Secret scanning is on, with no open alerts (V, 2026-12-21). Code scanning's 40 open alerts were read on 2026-12-21, NEW-391 |
| An AI reviewer started by GitHub on every pull request | Not taken. It needs V's Claude sign-in stored in a public repository's settings and costs usage on every push; the same briefs run from `.claude/agents/` before a release |
| A second company's AI reviews each stack | V decides, NEW-380 |
| Crash reports and usage numbers from a service | Errors already reach the app's own log in the account. A service waits for V's privacy call: items 44 and 72 |
| The rules saved as a skill, and in the project's instructions | Not needed once the work is in the repository: CLAUDE.md, `docs/STANDING.md` and `docs/GLOSSARY.md` load there, and the checks hold them |
| About 140 project documents, many out of date | One handoff now, `docs/HANDOFF.md`. Deleting the old ones waits on V, NEW-351 |

## Is the product run properly (2026-12-21)

| Point | Where it stands |
|---|---|
| No database backup | Built. Starts with V's nine steps in his private repository, NEW-345 |
| The database switches itself off when idle | Done. Pinged daily; the ping is checked daily |
| Big releases sit unmerged | Done. Each merges when its own run is green (V, 2026-12-21) |
| The preview shares the live sign-in | Open, waits on V's steps: item 23 |
| Privacy note, health note, leak plan, terms | The plan is written, V to read it, NEW-347. The note is in Settings; a page before sign-up, NEW-346. Terms with a lawyer before a public launch, item 123 |
| Only AI knows the code | A one-page start for an engineer with 2.97, NEW-352. A paid human review: item 135 |
| Suites named after old releases | 2.99, CA-1 |
| Too many trackers; use GitHub Issues | One tracker, PENDING.md. Issues not taken: the checks read the tracker, and a row needs its evidence beside the code it was found on |
| Three names for one release | Done from 2.95.1: a tag and a CHANGELOG.md entry by version |
| Nobody owns the whole picture | Done. `docs/OPERATIONS.md` before any task, and the daily check fails when it goes 14 days unread |

## How fast teams work (2026-12-21)

| Point | Where it stands |
|---|---|
| Build inside the repository on V's computer | Installed 2026-12-21. The work moves once the laptop review's steps are done (below) |
| Automatic checks decide a merge | Done. The `test` check waits on every job |
| Look at a ready-made sync tool before writing more sync code | Compared, `docs/SYNC-CHOICE.md`. Ours stays (V, 2026-12-22), NEW-356 |
| Merge small changes as they are done | Done. Unfinished work stays on its branch, so no switches are needed yet |
| Freeze new scope | Kept in the order: nothing new for lifters until Stack 2 is in. The 172 items stay V's list |
| Main protected | On, by a ruleset whose bypass list is empty, NEW-360. It does not cover `gh-pages`, which the live site is served from, NEW-389 |
| Checks that email on failure, a limit on open releases, a weekly scorecard | Done. `scripts/operations.js`, daily. The limit is two open releases, not one, so the next can be tested while one runs |

## The screens (2026-12-21)

| Point | Where it stands |
|---|---|
| The first page doesn't say where the app runs or what it costs | V decides, NEW-358 |
| "Next sets: 75 lb, up" may push the next set down | Tried on 2.95: it doesn't. The line appears under the last set, NEW-359 |
| The menu button and photo out of line on a computer (V's screenshot) | Fixed in 2.95.1, NEW-357 |
| "Accidentally scavenging for 1 million issues" (V): the app isn't judged as a whole | Done 2026-12-22, before the saving work, NEW-381 (below) |
| "Post quantum" (V) | Checked: Ironlog has no public-key encryption of its own. The connections are GitHub's and Supabase's. The backups use AES-256 with V's passphrase, which a quantum computer is not known to break |

## The laptop and the backups (2026-12-21)

From the setup chat's security review, which stays in V's project (claude/ironlog-laptop-cutover-security.md).

| Point | Where it stands |
|---|---|
| A. The backup job showed its secrets to outside packages | Right, and fixed before either was set, NEW-382 |
| B. Any branch could reach the repository's secrets | Gone: neither secret is ever in this repository, NEW-383 |
| C. Strangers could download the encrypted files | Right. V chose a private repository that runs the job itself, NEW-384 |
| D. The laptop's GitHub access is too broad | Done by V, 2026-12-21, NEW-385 |
| E. Ubuntu can read the Windows drive | Done by V, 2026-12-21, NEW-386 |
| F. Whether main's protection can be bypassed | No: checked 2026-12-21, NEW-360 |
| G. The live site's branch has no protection | Right. The preview on the live address is a second way in, found checking it. Waits on V's go, NEW-389 |

## A lifter's log, and the nudges (2026-12-22)

15 findings and 10 nudges (claude/ironlog-real-log-findings-and-nudges.md in the project; V accepted all its
recommendations that morning). Each was tried on the code with made-up lifters. V's word on them: no fixing one by one;
two root causes, one fix each, the plan before any building.

| Point | Where it stands |
|---|---|
| F1 One real machine becomes several | True. Typing a machine's own name again also makes a second one. NEW-403, 2.98 |
| F2 An open workout ends the streak, no reason said | True. NEW-397 |
| F3 One lift's new level takes "Lighter" off a past week | True, and so is the cause given. NEW-398 |
| F4 A skipped week: out of one average, in the other | True; a rest week is left out unsaid too. NEW-399 |
| F5 "+LB" over a value in kg | True, and wider: any lift with a best in the other unit. NEW-407, the laptop's first change |
| F6 The lift chart joins machines | True, and its table. NEW-404 |
| F7 PRs and bests don't name the machine | True. Bests do follow the machine in use; they don't say so. NEW-405 |
| F8 A cut-short workout and a late deload count as full | True. The late deload reads four ways at once, one of them "Deload due" the Monday after it. NEW-400; cut short is item 41 |
| F9 A deload written only in a note | True. NEW-401, with nudge N5 |
| F10 A workout of the split undone for weeks | True for fixed weekdays only; a rotation waits for it. NEW-408, with nudge N2 |
| F11 A PR under the planned reps reads as plain progress | Partly. It counts only when it is the strongest set yet, so a flat lift gets none; that the reps fell short is not said. NEW-409, with nudge N7 |
| F12 Rows of 0 for weeks with no cardio | True. NEW-410 |
| F13 Stats shows pieces, not the story | Placed with item 126, 3.3 |
| F14 Two exercises with one name | True. NEW-406 |
| F15 The Privacy note doesn't mention AI | True. Item 123 |
| Two root causes? | The first, yes: no one rule for a week, NEW-396. The second, half: the log holds one key a machine, but not one name, no join, and no screen says it, NEW-402 |
| The nudges and their rules | Accepted by V, each in its release, NEW-411; N6 last and off until he sees it, NEW-412. N9 is mostly built: Muscles already ends with that line. Every notification waits for 3.8's server piece |

## The whole-app walkthrough (2026-12-22)

Our own check, on the live app's files (NEW-381). Ten findings that hurt and seven smaller, NEW-413 to NEW-429. A third
root cause came out of it: what an exercise asks today is worked out twice, NEW-413.

## The independent review of 2.96 (2026-12-25)

Written in V's project from the code alone, without our own notes: 22 findings, none that loses or changes a log. Each
was checked here.

| Point | Where it stands |
|---|---|
| "Done" with sets left does nothing the first time (its own note, the same day) | True, and wider: five actions, one cause. NEW-467 |
| 1 A suggestion's sentence with wrong reps | True, seen here. NEW-468, the training release's first step |
| 2 Joints guessed from a lift's name | True, read here from the live build. NEW-469 |
| 3 One set, two numbers | True, run here. NEW-470 |
| 4 A start that fails leaves a blank page | True by reading; not made to happen. It goes with the new app's first run |
| 5 Clashes counted twice on a workout open on two phones | True by reading; no lifter sees the count. Goes with the old saving's code |
| 6 Eleven small ones | Two read and true: a second weigh-in on a day has no Undo, and one flag is set outside `act`. The rest not checked one by one; each is read when its file is next changed |
| 7, 8 Every weigh-in, History edit and Finish redoes the whole log | True. Measured here in the browser slowed four times: 95 ms at one year, 308 ms at three years with a weigh-in every day, of which about 130 ms is one lookup made in the wrong order (`setread.ts`). That lookup is put right in the training release; the rest waits until a lifter's own phone shows it |
| 9, 10 A save works out the whole log again, two to four times | True by reading; its times not run again. Taken in the training release, which also deletes the old saving's code |
| 11 The draw on each keystroke is not timed | Not checked. Timed first, with the new workout screen |
| 12 The page is not made smaller before it ships | True: 458 KB sent, 349 KB if it were. Not now: it is fetched once a release, and an error report would name no line |
| 13 The old saving's code cannot run on the live site | Already planned, with the training release |
| 14 The test hook ships, and hides unused code | True: 421 names. The hook stays, so that the files tested are the files published (CA-2 has the question). What only the hook uses can be listed by a check, and removed |
| 15, 16, 18 Leftovers, and comments that no longer match | Four read and true. The wrong comments go with the next release that touches each file |
| 17 "Problem reports you sent are kept" is not true | Not taken as put. The report V reads is kept, as the sentence says; the database's copy and its picture go with the account (NEW-451) |
| 19 Bracketed asides in the app's text | Known, item 9 |
| Five studies checked, five as our notes say | Good to have |

## The reviews of 2.97 (2026-12-26)

Three, by chats that changed no code. Their own pages stay in V's project.

| Point | Where it stands |
|---|---|
| Were the agreed special cases kept while the rules were made simpler | One was lost, a stack's 10 lb step where a machine moves from plates to a pin, and came back. Its other points: a rep goal that moved after it was reached and "about 10% off" taking half (NEW-497, NEW-500), 0 lb on a stack (NEW-496), a page too wide on the smallest phone |
| Every calculation: numbers asked for that no lifter would do, rules that could answer one question two ways | Two rules written and run outside the app, then built: the next load (NEW-500) and looking back (NEW-501). Later points from running them in the app: NEW-508, NEW-515, NEW-527, NEW-528 |
| The independent review of 3401d8c, 796e9ebf and 8310e03 | Its thirteen faults are fixed and run again by it on 8310e03, but for the old saving's code, which goes right after 2.97. Five small things from its security check are placed in the plan for 2.98; docs/SECURITY.md's and docs/OPERATIONS.md's lines are corrected here |
| Lifters who only log the reps shown stay at a load on light cables, raises and curls | Better than it was, still worse than 2.96 on the lightest stacks and on 3 x 5: a one-tap offer of the next weight is 2.98's. V is told before he merges |
