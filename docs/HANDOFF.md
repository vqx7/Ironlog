# Handoff

One page, replaced in place at the end of every session. It says where the work stands; PENDING.md says what is open.

## Who changes the code

One Claude at a time: since 2026-12-26 the thread "Finish Ironlog release 2.97" of V's Claude project, in the cloud (V's go,
2026-12-26), so that the work goes on with his laptop off. Claude Code on the laptop changes no code until it is handed
back. Whoever stops pushes both folders, this one and `private/`, rewrites the block under "PAUSED" in `private/README.md`,
and says so; whoever starts pulls both first. What any other chat says goes in `docs/REVIEWS.md`, weighed as any review.

In the cloud, `private/` is a clone of `ironlog-notes` put inside the repository's folder, as on the laptop. Chromium there is
the one installed, not Playwright's own, and WebKit is not installed: GitHub's run is the first in WebKit. The cloud's
access can change a workflow file (NEW-395), and never does.

V is not a programmer. He reads plain words, version numbers and button names, never file names or tracker numbers. He
approves each command and edit Claude Code asks about, so ask in batches that make sense to him, and say what each is for.

## Where things stand

- 2.92 to 2.96 are live, each merged and approved by V: 2.96 (#168, build r154) on 2026-12-24.
- **2.96** is one way of saving (docs/RULES.md, R; CHANGELOG.md says it in plain
  words). It holds what was planned as 2.96 and 2.96.1 but for one thing: the old saving in documents still runs for the
  suites' stand-in cloud, which has no rows (`sync.ts`, `merge.ts`), and what reads an old account's documents stays until
  V says so (NEW-394). Its new suites are `tests/saving.js` and `tests/old-accounts.js`; the
  account suites now run on a stand-in server that has the rows' tables, as the live one does (`tests/fake-supabase.js`).
- **The order from here** (V, 2026-12-24 and 2026-12-26): the training logic (2.97, then 2.98 for more kinds of plans), then the
  screens (3.0), each from one page of rules an independent checker has attacked. No small release between. The whole app was read as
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
- `docs/OPERATIONS.md` was read through on 2026-12-23. Its gaps each have a row.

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

1. 2.96 after it went live: "Copy Diagnostics" from one of V's phones came on 2026-12-25 (synced, no difference found, no
   error kept); the other he takes as fine, not checked. The "Accounts on documents" and "App errors" queries are read by V. Then "Erase Everything" and "Remove Photo" delete the old
   copy a moved account kept, with the next release (NEW-463; V's yes, 2026-12-24).
2. **2.97, the training release, being built on `r155`, draft pull request #169** (V, 2026-12-25: everything in one
   release, no 2.96.1, no small releases). V answered the one page on the plan the same day: every recommendation.
   - **Built, part 1:** the open workout stays the same one whatever saves or syncs, so "Done" and every other answer and
     Undo works the first time (NEW-467); "Sign Out" with no signal says changes are missing from the account only where
     they are (NEW-472). Not tried on a real phone.
   - **Built, part 2:** the app's ask is numbers with their reason, and its words are made last (`askwords.ts`, NEW-468); a
     row's gray load and gray reps always belong together (`rowask.ts`, `tests/gray.js`), and "Asked" names the load
     really asked (NEW-442). No suggested load or target number moved: 122,760 asks on 120 random logs, 2.96 beside it.
   - **Built, part 3, the judge:** what the app asked is saved with the exercise at Finish (`goal`), and one function
     (`judge.ts`) says for the card, the recap and the next target whether it was beaten (NEW-438, NEW-473 to NEW-475);
     more load is said to be due only where the target is at more load, and Today, Stats, the coach and the workout ask a
     lift one way (`askForIn`, NEW-476). `tests/beaten.js`; `tests/coherence.js`, More load. A workout saved before it has no goal
     and is read as on 2.96. The targets it moves go on V's before and after list, with the next part's.
   - **Built, part 4, the next load:** one function decides it (`nextload.ts`, NEW-477, NEW-500), from the page of the review of
     every calculation (V, 2026-12-26): what would last time's reps be at the next load. docs/RULES.md, "The next load", is
     the rule; `tests/nextload.js` holds it to answers worked out outside the app. "Hold the Weight" and "Push Me to
     Progress" go with it (`tests/hold-weight.js`), and the one list of priority muscles (`tests/priority.js`).
   - **Built, part 5, looking back** (NEW-501, the same review's second page): one score for a set, by weight and reps alone;
     PRs, bests, goals and a lift's one word read it (`setread.ts`, `prs.ts`, `trend.ts`); weekly targets follow the plan
     (`targets.ts`); the lighter week is a question (`coach.ts`). `tests/lookback.js`. The 296 older checks it changed are in
     PENDING.md, "Checks changed or removed", each with its reason.
   - **Built, part 6:** a ready-made routine asks which days you train (NEW-419; `tests/set-days.js`).
   - **Built, part 7:** "Erase Everything" and "Remove Photo" take the copy an older account kept from before its move
     (NEW-463), the first two faults the independent review of 3401d8c found (NEW-508, NEW-509), and one function that
     cleans the error log (NEW-464).
   - **Built, part 8:** machines joined and separated, one name for one exercise, a sore joint's lifts (NEW-402 to 406); weigh-ins
     brought in with a log, and its workouts joining the routine's days (item 60; `tests/importing.js`).
   - **Built, part 9, proof on whole logs and real days:** the same log says the same however it was made (`tests/whole-log.js`),
     in pounds and kilograms (`tests/units.js`), and on days that go wrong (`tests/real-days.js`). What they found is fixed
     (NEW-512 to NEW-514), with the lifter who only logs the reps shown (NEW-515) and a weigh-in in notes (NEW-524). Last, from
     the checks of the list for V and the review of 93a5be22: one bad day no longer brings a weight down or hides "Up" (NEW-527,
     NEW-528), a load that is missed comes down also where the lighter sets were taken (NEW-529, NEW-530), and "Work Toward" states no
     estimate from sets of 15 (NEW-526).
   - **Built, part 10:** the index of the log and the readings both sides use are a layer of their own, read by the engine and the
     analytics, which never read one another (item 54); `README.md` is an engineer's first page (NEW-352).
   - **Frozen since 2026-12-26, 23:05 in V's time:** a new finding goes to the plan, unless it loses a log or gives advice worse
     than the live app's.
   - **Next, in this order:** the preview looked at in phone size; the independent review's recheck on the final commit, with the
     security check; the calculation review's made-up lifters run on it; V's list of every target and screen that moves; then
     V merges, when he chooses.
   - **Not in it** (V, 2026-12-26, on a card): lines of sets, percentages and the all-out last set. They are 2.98, "More kinds
     of plans", before 3.0.
   The review of 2.96 is in `docs/REVIEWS.md`.
3. Right after 2.97, a step of its own (V, 2026-12-26): fewer tests that find nothing of their own. The second pass over the
   packaged copy, the suites named after releases joined by subject (`tests/SUITES.md`), the rules no check holds (item 172),
   docs/RULES.md at one rule a line (item 73), and the old saving's code that only the stand-in cloud runs, deleted with
   the checks that hold it alone. Each check that goes is named with what covers it, and V sees the list first. `logJoinedDraft`,
   `photoReconcile` and the photo's document go with it (NEW-461, NEW-462).
4. The packages left, their own change after 2.97: NEW-375, and NEW-378 with the security check.
5. The training logic is 2.97, then 2.98 for more kinds of plans (V, 2026-12-26). Then
   the screens as one, 3.0: what was planned as 3.1 to 3.6. Each starts from one page of its rules, checked by someone who didn't write it, before any code.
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
- Before a push (V, 2026-12-23): the type check, `join:check`, hygiene, and every suite the change touches, on the source
  and on the standalone build (CLAUDE.md, How work is done 1 has the commands). The full `npm test` isn't required here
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
  Playwright downloads, so the tests are pointed at it (`executablePath`, by a file loaded before them). A new push to `r155` stops GitHub's run in progress.
- `wording`, `migration` and `engine` hold every sentence, every stored field and the share of the engine that is run: any new
  help text, field or module meets them. Run all three to their end before a push (2026-12-27: a push missed each).
- A check that reads a property the app no longer has passes without checking anything (2026-12-27: six suites did). Before a
  name is taken out of what `window.__ironlog` gives, search the tests for it.
- `tests/engine.js` writes about 3.5 GB of made-up logs to the temporary folder. On this laptop `/tmp` is memory (7.7 GB):
  every run here is given `TMPDIR=~/.cache/ironlog-tests/tmp` (2026-12-25, when it filled up twice).
- A pull request's jobs: `gh run list --branch <branch>` and `gh run view <id>`. Merge with the tested commit named
  (`-f sha=`), then wait for `main`'s own run and its `live` job, which asks the site itself, before saying live.
- GitHub starts scheduled jobs hours late, most days between late morning and mid-afternoon.
