# Handoff

One page, replaced in place at the end of every session. It says where the work stands; PENDING.md says what is open.

## Who changes the code

One Claude at a time: Claude Code on V's laptop (`~/ironlog`, Ubuntu 26.04 inside Windows, VS Code, Node 22, Chromium
and WebKit installed), from the day this page reached `main` (V's go, 2026-12-22, 11:46). It does the steps under
"First, on the laptop" before anything else. The claude.ai chats change nothing here any more; what one of them says goes in
`docs/REVIEWS.md`, weighed as any review.

V is not a programmer. He reads plain words, version numbers and button names, never file names or tracker numbers. He
approves each command and edit Claude Code asks about, so ask in batches that make sense to him, and say what each is for.

## Where things stand

- 2.92 to 2.95.5 are live (2.95.4 on 2026-12-22 at 09:18 PT, pull request #161, build r148; 2.95.5 at 09:21, #162,
  build r149), which ends Stack 1.
- **2.95.6 is under way** on the branch `r150` (build r150): the unit in All-Time Bests (NEW-407), minus and plus after
  "+ Drop" or "+ Set" (NEW-420), and the ✕ that threw typed text away (NEW-421).
  Pull request #164, pushed on V's yes (2026-12-23). Its first run failed on one check of `session` that expected the old
  way (NEW-421), corrected in a second commit. Once its run is green, V tries the preview; it is merged only on his word.
- **2.95.7 is built** on the branch `r151` (build r151), stacked on r150, on V's yes of 2026-12-23: where a typed set goes
  (NEW-434), a calibration set's help on an assisted machine (NEW-436), what a tracker row names (NEW-433), and why two
  suites stop on the standalone build (NEW-435, not a problem). Its pull request waits until V has tried 2.95.6, because
  the preview shows only the latest one (V, 2026-12-23). It isn't merged without his word either.
- The backups run nightly in V's private repository `ironlog-backups`, which Claude can't see, on purpose. The first was
  kept and opened on 2026-12-22; the date of the newest green run V showed goes in `docs/OPERATIONS.md`, every 14 days.
- The live site is published by one job on `main`, once V approves it on GitHub. The one way found past that needs a token
  that can change a workflow, and none is left but V's own sign-in (NEW-395, fixed 2026-12-23): this laptop's push of one
  was refused (step 4 below), and so was the build chat's, with a 403, after V suspended the Claude app.
- `private/` has its second copy, in V's private repository `ironlog-notes` (step 5 below).
- V's plan, his 172 items and all his decisions are in `private/` on this computer (its README says what is what).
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

1. 2.95.6, then 2.95.7, to live. Then what V answered on 2026-12-22, 19:52; each is a release of its own and stores nothing new
   (`private/week-and-machine-plan.md`):
   - **2.95.8: go, on conditions.** The one rule for a week (NEW-396), once 2.95.7 is live. It merges only when the whole
     `npm test` passes, the engine suite run to its end and no check loosened, and V has first seen the list of every
     number that changes: its screen, before, after and why the new one is right, on made-up lifters.
   - 2.95.7 (above): its pull request once V has tried 2.95.6.
   - **2.95.9: not a go.** Yes to the idea of the gray reps as today's target (NEW-413). Build nothing: V first sees a
     picture at phone size, today beside the new one, and how a set checked without looking can't log reps nobody did.
   - V tries each release on its preview before it merges, in three steps or fewer, never several saved up; at 2.96 a
     careful try with a backup from each phone first; at 2.99 and 3.5 a whole workout. Remind him (V, 2026-12-23).
   - While 2.96 is built, work that touches no code can go beside it: the new workout screen drawn for 3.1 and shown to V
     (he said it "could be a good idea"), the evidence behind the math, the ready-made routines against their sources.
2. Nine documents about saving from V's project, into `private/archive/`, before 2.96 (NEW-431). V said yes to copying
   them by hand, 2026-12-23; the list is in `private/master-plan.md`, 2.96. The export stays on hold. The tenth
   there, on which version an account asks for, he had kept on the list himself. Check that they are there, and read each for anything private, before the notes are sent.
3. 2.96, one way of saving. It waits on step 2, a backup file from each phone, two read-only queries (OWNER.md) and V's
   go. It keeps what reads an old account (NEW-394). Before its recheck, 16 rows need their script built again, each row
   saying on which builds, and RC60-6 a new case. RC62-3 needs a fix of its own: it fails with the rows too (2026-12-23).
4. The updates left, one a release: NEW-375, and NEW-378 with the security check.
5. 2.97, then 2.98 with machines (NEW-402).
6. **Remind V before each of these starts** to copy one document from his project into `private/archive/` (his yes,
   2026-12-23): 2.98, `ironlog-spec-units-gear-machines.md`; 2.99, `ironlog-387-audit-report.md`; 3.0,
   `ironlog-research-note-2.92.md`. At 3.0, ask him item 112's question too.

## Waiting on V

The main ones; PENDING.md, "Decisions waiting on V", and OWNER.md have them all.

- His go for 2.95.9, once he has seen its picture and how it avoids logging reps nobody did (NEW-413).
- The nine documents about saving copied into `private/archive/` (NEW-431).
- A backup file exported from each phone, two read-only queries, and his go for 2.96 (OWNER.md).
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
- A pull request's jobs: `gh run list --branch <branch>` and `gh run view <id>`. Merge with the tested commit named
  (`-f sha=`), then wait for `main`'s own run and its `live` job, which asks the site itself, before saying live.
- GitHub starts scheduled jobs hours late, most days between late morning and mid-afternoon.
