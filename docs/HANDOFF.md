# Handoff

One page, replaced in place at the end of every session. It says where the work stands; PENDING.md says what is open.

## Who changes the code

One Claude at a time: since 2026-12-26 the thread "Build Ironlog release 2.98" of V's Claude project, in the cloud (V's go,
2026-12-26), so that the work goes on with his laptop off. Claude Code on the laptop changes no code until it is handed
back. Whoever stops pushes both folders, this one and `private/`, rewrites the block under "PAUSED" in `private/README.md`,
and says so; whoever starts pulls both first. What any other chat says goes in `docs/REVIEWS.md`, weighed as any review.

In the cloud, `private/` is a clone of `ironlog-notes` put inside the repository's folder, as on the laptop. Chromium there is
the one installed, not Playwright's own, and WebKit is not installed: GitHub's run is the first in WebKit. The cloud's
access can change a workflow file (NEW-395), and never does.

V is not a programmer. He reads plain words, version numbers and button names, never file names or tracker numbers. He
approves each command and edit Claude Code asks about, so ask in batches that make sense to him, and say what each is for.

## Where things stand

- 2.92 to 2.97.1 are live, each merged and approved by V; 2.97.1 (#171, build r156), with all of 2.97 (#169) in it, since
  2026-12-27. CHANGELOG.md says what each holds. Nobody has used 2.97.1 on a real iPhone.
- **2.98, "More kinds of plans"**, is on the branch `r157`: built, its contents closed (V's yes to the rules and to the one design,
  2026-12-27). Its first commit changes no plan and no screen: one list of the loads a lift has and one reading of a workout
  (`loadsteps.ts`, `nextload.ts`), the old way of saving taken out (NEW-540; V's yes) and each test run once, on the packaged app.
  The second is the new plans: NEW-544 says what they are and docs/RULES.md, "Plans with more than one kind of set", every
  rule; NEW-545 is the opening made faster, NEW-546 to NEW-551 the wrong weights
  and untrue reasons found by using the app and by reading its reasons against made-up lifters' logs.
- **One way of saving**: an account is its rows, on every phone and in every test. What reads an old account's documents, to
  move them once, stays until V says so (NEW-394; `rowsmove.ts`, `rowsread.ts`, `tests/old-accounts.js`).
- **How a release goes** (V, 2026-12-27, tired of steps and small releases): one design he says yes to, contents closed when the
  building starts, one build, one review that starts by using the app for weeks as a lifter does, one full run, one preview, one merge.
  What is found later goes to the next main release, unless it loses a log, gives wrong advice or blocks a workout.
- **The order from here** (V, 2026-12-24, 26 and 27): 2.98 for more kinds of plans, then the screens (3.0). The whole app was read as
  one system and every file read against the plan; V got one page with what changes and all the questions, and agreed to
  every recommendation on 2026-12-25.
- The backups run nightly in V's private repository `ironlog-backups`, which Claude can't see, on purpose. The first was
  kept and opened on 2026-12-22; the date of the newest green run V showed goes in `docs/OPERATIONS.md`, every 14 days.
- The live site is published by one job on `main`, once V approves it on GitHub. The one way found past that needs a token
  that can change a workflow: the laptop's can't (step 4 below), the Claude app's can, and V turned that app back on on
  2026-12-26 for the work in the cloud (NEW-395).
- `private/` has its second copy, in V's private repository `ironlog-notes` (step 5 below).
- V's plan, his 172 items and all his decisions are in `private/` (its README says what is what). The order of the releases
  from 2.97 on is V's of 2026-12-26: 2.97, 2.98, 3.0, 3.8, 4.0, 4.2, 4.3, the launch gate, 4.4, 4.7, 4.1. The earlier plan's
  2.99 and 3.1 to 3.6 are part of 2.97 and 3.0, and every open row names one of these.
- `docs/OPERATIONS.md` was read through on 2026-12-27, line by line against GitHub and the code. Its gaps each have a row; the new
  one is that nobody has checked that ironapp.org renews by itself (NEW-535).

## First, on the laptop

Done, all but the end of step 6; kept for a new laptop. In this order. No code changes before step 3 is done. V has
pulled `main` and placed `private/` before he opened this session; if CLAUDE.md doesn't name `private/`, stop and say so:
the session started from an old copy.

1. Read CLAUDE.md, then what it says to read every session, `private/DECISIONS.md` included.
2. V pastes ten questions. Answer them from the files alone, naming the file each answer is in; say so where one doesn't
   say. A miss is fixed in the files.
3. Prove the laptop: `npm install`, `npx tsc --noEmit -p .`, `npm run join:check`, `node tests/hygiene.js`, then one full
   `npm test`, timed. Write the time below, under "Learned on the way".
4. Prove what its token can't do: on a throwaway branch, change one comment in a file under `.github/workflows/` and push.
   GitHub must refuse it. Then tell V to suspend the Claude app (OWNER.md, "Now", 1).
   **PASSED 2026-12-23.** Pushed once, on the branch `token-test`, deleted here after; nothing reached GitHub. Its words:
   ```
   ! [remote rejected]   token-test -> token-test (refusing to allow a Personal Access Token to create or update workflow `.github/workflows/mutation.yml` without `workflow` scope)
   error: failed to push some refs to 'https://github.com/vqx7/Ironlog.git'
   ```
   V suspended the Claude app after it, and the build chat's push was then refused with a 403 (2026-12-23, 11:09).
5. A second copy of `private/`, in a private repository of its own (OWNER.md, "Now", 2; NEW-430).
   **DONE 2026-12-23**, on V's yes to the list of files: one commit, 66 files, pushed to `ironlog-notes` only. A fresh
   copy taken back from GitHub is the same, file for file. Two things in the folder are left out on purpose:
   `real-log-findings.md`, which stays on this laptop only (V), and `out/`, which the scripts make again. Ironlog still
   ignores `private/` and tracks nothing in it.
   **At the end of every session**, from `~/ironlog`: read what `git -C private status --short` lists (no password, no
   real log, nothing docs/STANDING.md's "Real lifters' data" keeps out), then `git -C private add -A`, commit, and
   `git -C private push`. `git -C private status --short --branch` must then show nothing ahead and nothing changed.
   `private/README.md` has the exact commands.
6. The first release from start to live: 2.95.6 (above).

## Next, in order

1. 2.98: the review's yes or no, one push, one full run, the preview, then V tries it, merges it and approves it.
2. Whether ironapp.org renews by itself, and the backups' newest date (OWNER.md, Now, 5 and 10).
3. Left of the tests' own work (V, 2026-12-26): the suites named after releases join their subject as 3.0 redraws each screen
   (`tests/SUITES.md`), the rules no check holds (item 172), docs/RULES.md at one rule a line (item 73). What was learned: of 110
   runs that failed on GitHub from 2026-10-02 to 2026-12-27, the packaged copy's second pass alone found one fault of the app
   (NEW-180), and a suite failed in WebKit alone 46 times, faults and tests both, so that run stays. The old saving's tests hid a
   fault by running on code no lifter ran (NEW-536), so they were moved to the account's rows, not deleted.
   Two tabs on one phone still join a clash by the log's documents (`mergeChunk` and what follows it, sync.ts), with rules of
   their own beside the rows' one (`decide`, rowsrule.ts): the next place where one rule could do the work of two.
4. The packages left, their own change after 2.97: NEW-375, and NEW-378 with the security check.
5. **3.0**, the screens as one, what was planned as 3.1 to 3.6. It starts on its own branch off 2.98's last commit once 2.98's preview
   is up, without waiting for V to try it (V, 2026-12-27): first the causes the small faults share, which change no screen's
   look, then the screens, each once V has approved its drawing.
6. At 3.0, ask V item 112's question. The documents of his claude.ai project are in the project's own files since
   2026-12-26, so he copies none by hand.

## Waiting on V

The main ones; PENDING.md, "Decisions waiting on V", and OWNER.md have them all.

- A second company's AI on the saving stack (NEW-380); the first page's line (NEW-358).
- Code scanning's list (NEW-391): he sees it, then dismisses the false alarms on GitHub.
- The leak plan read (NEW-347); D5, E1, E3, D6, the rate-limits screenshot; the 2.93 phone check (OWNER.md).
- The eight accounts still on the old format are all kept until he says otherwise (V, 2026-12-22; NEW-394).

## What the laptop's token can't do

- Change a workflow file, or merge a pull request that does: V does those on GitHub himself (NEW-385). The update bot's
  pull requests for GitHub's own actions are of this kind.
- Read check runs: read the run's jobs instead (CLAUDE.md, Releasing).
- Stop a run or run it again: V does, on the run's page. An older run of `main` may simply finish.
- See any other private repository but `ironlog-notes`. It ends about 2027-03-21.
- Approve a release. V does, on its run: **Review deployments**, then **Approve and deploy**.

## Learned on the way

- `scripts/backup.js` changed: `scripts/private-backup.yml` must name the new commit and fingerprint (`tests/hygiene.js`
  16 fails until it does), and V pastes the job again. Merge such a change with a merge commit, so the commit stays.
- Before a push, run every suite that names a word, field, button or package the release touches. Each of the first
  runs that failed on GitHub (2.95, 2.95.1, 2.95.3) failed in a suite not run here first.
- A full `npm test` on the laptop took 93 min 20 s (2026-12-23, on 17aef8ac, Chromium, four suites at a time). It was not
  a pass: `r55-1` failed once, on an error from the computer's sound (NEW-432), and passed five times alone after it.
- Before a push (V, 2026-12-23): the type check, `join:check`, hygiene, and every suite the change touches, on the build it runs on
  (CLAUDE.md, How work is done 1 has the commands). The full `npm test` isn't required here
  any more; for a change to something most suites use, it still finds which ones the change touches.
- A suite run beside others here needs `IRONLOG_BUILT=1` after one `npm run build` and one preview build: without it
  each suite builds `dist/` again and pulls it from under the others (2026-12-24).
- 2.95.6 (2026-12-23): the full `npm test` was stopped on V's word before the standalone build's part ended. Ten suites
  failed in it, on taps of a question's old Cancel, two on what the release changed on purpose, one on comments. Nine
  were corrected and pass alone; `session` was corrected by reading and not run again, so GitHub's run was its first,
  and it failed there on a check of L-62. A suite corrected is run before the push, or named to V as not run.
- A test that taps "Cancel" uses `mCancel`; `mClose` is the ✕, Close and Done, which keep a sheet with typing (2.95.6).
- Three suites check nothing on the laptop and still print PASS, with "note skipped" under them: `sql-two` and `backup`
  (no Postgres server here) and `supabase-real` (no test project's settings here). Only GitHub's run checks them, in its
  jobs `sqltwo`, `backup` and `supabase`.
- The claims check before every message that says live, fixed or done. It found a wrong name in 2.95.2 the day it went
  out.
- The update bot's changes are made again on the next release's branch, never merged alone. The account's library
  comes alone.
- Never run Prettier on an old test file: it lays the whole file out again. `src/` is held to it.
- In the cloud: 4 cores, so 3 suites at a time; a suite past ten minutes runs in the background. Its Chromium is not the one
  Playwright downloads, so the tests are pointed at it (`executablePath`, by a file loaded before them). A new push to a branch stops GitHub's run in progress.
- `wording`, `migration` and `engine` hold every sentence, every stored field and the share of the engine that is run: any new
  help text, field or module meets them. Run all three to their end before a push (2026-12-27: a push missed each).
- A check that reads a property the app no longer has passes without checking anything (2026-12-27: six suites did). Before a
  name is taken out of what `window.__ironlog` gives, search the tests for it.
- `tests/engine.js` writes about 3.5 GB of made-up logs to the temporary folder. On this laptop `/tmp` is memory (7.7 GB):
  every run here is given `TMPDIR=~/.cache/ironlog-tests/tmp` (2026-12-25, when it filled up twice).
- A pull request's jobs: `gh run list --branch <branch>` and `gh run view <id>`. Merge with the tested commit named
  (`-f sha=`), then wait for `main`'s own run and its `live` job, which asks the site itself, before saying live.
- GitHub starts scheduled jobs hours late, most days between late morning and mid-afternoon.
