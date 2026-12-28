# Running Ironlog: the whole-project check

What a production app holding people's training and health data needs, checked as a whole, not release by release
(V, 2026-12-21: release reviews only read the changed code against written rules, so something missing that no change
touches, like server backups, was never seen). Built from outside practice: the OWASP mobile list, Google's
production-readiness reviews and ordinary SaaS operations, cut to what an app of this size needs.

**When:** the chat running Ironlog reads this before any task, every session, and raises a gap that day. The
housekeeper rechecks every line at every release, and the security check before anyone new is invited, whatever
changed. A gap gets a row in PENDING.md with a release, like any finding. `tests/hygiene.js` fails the build when the
date below is more than 14 days old, or when a line that is not OK names no row in PENDING.md.

Statuses: **OK** (in place, with its evidence), **GAP** (missing, placed in a release), **DECISION** (V's call, asked
with a recommendation), **GATE** (placed before anyone new is invited).

Last checked: 2026-12-28 (on 3.0's branch, before its push; every line read against the code and against GitHub where GitHub shows it, what only V can see as he last showed it)
Backup last seen: 2026-12-25

| Area | What | Status | Evidence | Row |
|---|---|---|---|---|
| Data | Each phone keeps its own log, written ahead to a second copy before the database | OK | `logstore.ts`; `tests/storage-sync.js` | |
| Data | The account's database backed up every night, encrypted, kept where strangers can't download it, and restored every night into a throwaway database to prove it | OK | Runs in V's private repository (NEW-384). First green run 2026-12-22, about 10:39 PT, one file of 1.37 MB kept, seen on V's screenshot by the setup chat; V then opened the file with his passphrase. "Backup last seen" above is the date of the newest green run V showed; the daily check asks again after 14 days. Newest: V's screenshot of 2026-12-25, four green nights in a row, the last about five hours old | NEW-345 |
| Data | The database never pauses for lack of use | OK | `.github/workflows/keepalive.yml` pings both projects daily; GitHub stops scheduled jobs after 60 days with no commits, so this check looks at its last run (green on each of the four days to 2026-12-26) | |
| Data | Every saved shape loads in the current build | OK | `tests/migration.js` over every published build in `baselines/` | |
| Data | A change to the live database only with V's go, its SQL in `SUPABASE.md` and run on real Postgres first | OK | CLAUDE.md; the `sqltwo` job | |
| Data | A log deleted for good, and an old error, go when the app says they go | GAP | "Recently Deleted" says 30 days, and from 2.98 an old entry goes as the app opens, on the phone and in the account (`tests/storage-sync-account.js`, `kept`). Errors past 90 days still go only when a new one arrives, until V adds the daily job (OWNER.md, E4) | NEW-517 |
| Data | A bad release can be taken back without losing what was logged on it | OK | A pull request that reverts it; `tests/wayback.js` opens this build's log on the builds before it | |
| Data | A lifter can export a backup, and is nudged to | GAP | "Back Up to a File" is in Settings, "Your Data"; from 3.0 Today says "Only on this phone" with "Create Account" once there is a workout to keep. The once-only reminder to back up is V's to decide, not built | item 154 |
| Environments | The preview has its own address, phone storage and accounts, and never touches the real log | OK | Address and phone storage since 2.95.4, accounts since 2.95.5: `tests/preview.js`, and `tests/supabase-real.js` part 11 on the real test project | item 23 |
| Environments | The tests' account project is separate from live | OK | The `supabase` job on ironlog-test (OWNER.md G1), green on 2.98's commit (main's run of 2026-12-28) | |
| Security | The threats and what protects each are written down and current | OK | `docs/SECURITY.md`; 2.97's change read against it on 2026-12-26 by the security brief, on 8310e03: no log lost, nobody's data exposed. No file that saves or syncs changed after that commit. Read through again on 2026-12-27: one test it named had moved, and what Claude can reach on GitHub was out of date; both corrected. 3.0 changes no threat it lists; what it adds near saving (two more levels of sync, "Save My Log" on a start that fails, "Remove Note Pictures Too" on "Sign Out") is read by the security brief before its merge, not yet done on 2026-12-28 | |
| Security | Every table's row level security runs on real Postgres in every GitHub run | OK | `tests/sql-rows.js`, `tests/sql-docs.js`, `tests/sql-two.js` | |
| Security | Code scanning, its alerts read, and the outside actions pinned to their commits | GAP | `.github/workflows/codeql.yml`; a pull request that adds a high alert fails its own check (2.97's added none; 2.98's added one, a false alarm whose one cause is put right in 2.98, NEW-552). The 40 open on 2026-12-21 are read and the real faults fixed; the rest wait for V to see the list and dismiss them | NEW-391 |
| Security | Someone who finds a security fault can tell V privately | GATE | Off, read on GitHub 2026-12-27: V turns it on before any public launch (OWNER.md) | NEW-392 |
| Security | A workflow's secret reaches only the step that uses it, and no outside package runs where a token can write | OK | `tests/hygiene.js` 16 | NEW-382, NEW-387 |
| Security | The live database's two secrets, and the backups, out of this public repository's reach | OK | Neither secret has ever been set here, no workflow here names one (`tests/hygiene.js` 16), and the backup runs in V's private repository since 2026-12-22 (NEW-345) | NEW-383, NEW-384 |
| Security | V's laptop reaches Ironlog's repository alone, and no Windows files | OK | Cut down on 2026-12-21, on V's screenshots, recorded in the security plan; its token ends about 2027-03-21 (OWNER.md, Reminders) | NEW-385, NEW-386 |
| Security | Outside libraries and actions kept up to date, a fix for a known hole raised automatically | GAP | 2.95.1 adds the update bot (`.github/dependabot.yml`, weekly); eight of its pull requests are open on 2026-12-27, none for a known hole (`npm audit`: 0), and they are their own change now 2.97 is out; a fix for a known hole as its own pull request needs Dependabot security updates on (OWNER.md, D5) | NEW-375 |
| Security | Claude in the cloud reaches only what the work needs | OK | Read on GitHub 2026-12-27: `Ironlog`, `ironlog-notes` and `ironlog-preview`. It can't see the backups or the problem reports. That it could change a workflow is NEW-395, below | |
| Security | The address ironapp.org can't lapse | GAP | Whoever registered it next could serve a page of their own there, and a phone keeps a site's data under its address: that page could read the log and the sign-in on every phone that opened it. That it renews by itself, with a card that works, was never checked: two minutes, V's (OWNER.md, Now) | NEW-535 |
| Security | Sign-in and sign-up limited against guessing | GAP | The project's limits read by V from Supabase (OWNER.md) | item 145 |
| Legal and privacy | Training and health advice said to be estimates, not medical advice | OK | Settings' safety text (`settings.ts`), the Guide | |
| Legal and privacy | A privacy note that says exactly what the app keeps, where, and what it sends, matching the code | GAP | Settings has a short privacy line; the full page, the health data page and the terms are drafted since 2026-12-26 and wait on V's facts, then a lawyer | NEW-346 |
| Legal and privacy | A written plan for a leak: who is told, what is done, how fast | GAP | Written in 2.95.1 (docs/SECURITY.md, "If data leaks"); OK once V has read it | NEW-347 |
| Legal and privacy | An account can be deleted with its data | GAP | `supabase/functions/delete-account`; Settings. Problem reports already sent stay, with the email, and since 2.96 the question says so (NEW-451); that they go too is for the launch gate | NEW-521 |
| Legal and privacy | Making an account asks for age and consent, and shows the terms | GATE | It asks for an email and a password. Not built in 3.0: the lowest age and the terms are not decided. Before anyone new is invited | NEW-518 |
| Legal and privacy | The app says every use of the email, and names every service that sees it | GAP | From 3.0 the account's line says the email also gets the answer to a problem report. Whether every service that sees it is named was not read again | NEW-519 |
| Legal and privacy | "Sign Out" with the log cleared leaves nothing of the lifter's on the phone | GAP | From 3.0 "Sign Out" says note pictures are on this phone alone and offers "Remove Note Pictures Too"; built, its check still owed | NEW-520 |
| Legal and privacy | The copyright line | GAP | Waiting on V's full legal name | item 94 |
| Legal and privacy | Terms and privacy policy reviewed by a lawyer, including whether the FTC's health breach rule applies | GATE | Drafts before anyone new is invited | item 123 |
| Monitoring | Errors kept on the phone and readable in Diagnostics; problem reports reach GitHub | OK | `storage.ts` (the error log), `report.ts`, `supabase/functions/feedback-to-issue` | |
| Monitoring | The live site checked every day: it loads and runs the build main published | OK | `scripts/operations.js`, daily; first green run on main 2026-12-21, the newest 2026-12-27, read on GitHub 2026-12-28. 2.98 is live since: main's run of 2026-12-28 passed and tagged it | NEW-348 |
| Monitoring | A failed scheduled run emails V | OK | GitHub emails the person who set a schedule when its run fails; the daily operations run and the ping are scheduled here, the backup in V's private repository | |
| Monitoring | Crash reports sent off the phone automatically | GATE | V's privacy call | item 44 |
| Handover | The layers, the module map, every rule and its tests written in the repository | OK | `ARCHITECTURE.md`, `docs/RULES.md`, `docs/INVENTORY.md`, CLAUDE.md. 3.0 adds 33 modules: docs/RULES.md has its rules since 2026-12-28, and the module map and the inventory are written from the code in the same release (`tests/hygiene.js` fails until they are) | |
| Handover | V's plan, notes and decisions on the computer that does the work, with a second copy kept somewhere private | OK | In `private/`, on V's laptop and, since 2026-12-26, in the cloud, never in this repository (`tests/hygiene.js` 17); both are copies of V's private repository `ironlog-notes`, sent at the end of each session | NEW-430 |
| Handover | One page a human engineer can start from in a day | OK | `README.md`, written 2026-12-27 for 2.97: run it, how it is put together, the first change, where things are. Not yet tried by an engineer | NEW-352 |
| Handover | Each release tagged in git, with a changelog | OK | main tags what it publishes, first `v2.95.1`; CHANGELOG.md from 2.92, held by tests/hygiene.js | |
| Process | Nothing merges unless every job is green on the exact head commit | OK | CLAUDE.md rule 1; a ruleset on `main` requires a pull request and the `test` check, which waits on every job, and its bypass list is empty (seen by V, 2026-12-21; read from GitHub again 2026-12-27) | |
| Process | The live site changes only through `main`, and only with V's approval | GAP | Since 2.95.4, live 2026-12-22, one job on `main` publishes, through the `github-pages` environment, and the daily check fails if any part is undone (`scripts/operations.js`). V did its steps on 2026-12-22 and a push to `gh-pages` changed nothing. A workflow naming another environment got through that day; the laptop's token can't change a workflow, shown by a refused push, but the Claude app can, and V turned it back on on 2026-12-26 for the work in the cloud. With NEW-390 | NEW-395 |
| Process | No test removed or loosened without a written reason | OK | The `trust` job (`scripts/testtrust.js`) | |
| Process | A GitHub run takes well under an hour | OK | Eight shards a browser: 41 minutes for 2.95.1's passing run, against 70 to 77 before, and 30 to 40 for 2.97's; main skips its repeat on the same files. 2.97's first eight full runs failed, four of them on real faults, the others mostly on tests and records not run here first, which they now are (docs/STANDING.md); the last three passed, the final one in 38 minutes | NEW-350 |
| Process | A release goes live within days of its run turning green | OK | V merges each release himself, when he chooses, and approves it (CLAUDE.md rule 5; V, 2026-12-23): the daily check fails when a release stays green for more than three days, neither merged nor closed | |
| Process | One handoff document for the project, replaced in place each release | OK | docs/HANDOFF.md; deleting the older ones waits on V | NEW-351 |
| Process | Tests named by what they check, not by release | GAP | 70 suites named by release, a list `tests/hygiene.js` lets only shrink; what goes, what stays and what is joined is a list V sees before anything is cut (V, 2026-12-26) | CA-1 |
| Process | Saving and sync compared with an off-the-shelf sync tool before more sync code is written | OK | Compared: docs/SYNC-CHOICE.md. Ours stays (V, 2026-12-22) | NEW-356 |
| Accessibility | Contrast and tap sizes measured | OK | The design lead's checks; `tests/frame.js` | |
| Accessibility | Screen reader labels, the phone's text size and reduced motion checked | GAP | Not checked by any suite. From 3.0 text follows the phone's Text Size, not yet seen on an iPhone at each step | NEW-353 |
| Standing rules | V's standing rules read before work: CLAUDE.md, `docs/VISION.md`, `docs/STANDING.md`, and `private/DECISIONS.md` | OK | CLAUDE.md loads every session | |
