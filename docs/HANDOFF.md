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
  build r149), which ends Stack 1. No release is under way.
- The backups run nightly in V's private repository `ironlog-backups`, which Claude can't see, on purpose. The first was
  kept and opened on 2026-12-22; the date of the newest green run V showed goes in `docs/OPERATIONS.md`, every 14 days.
- The live site is published by one job on `main`, once V approves it on GitHub. The one way found past that needs a token
  that can change a workflow (NEW-395): this laptop's can't, and V suspends the Claude app's access once step 4 is done.
- V's plan, his 172 items and all his decisions are in `private/` on this computer (its README says what is what).
- `docs/OPERATIONS.md` was read through on 2026-12-22. Its gaps each have a row.

## First, on the laptop

In this order. No code changes before step 3 is done. V has pulled `main` and placed `private/` before he opened this
session; if CLAUDE.md doesn't name `private/`, stop and say so: the session started from an old copy.

1. Read CLAUDE.md, then what it says to read every session, `private/DECISIONS.md` included.
2. V pastes ten questions. Answer them from the files alone, naming the file each answer is in; say so where one doesn't
   say. A miss is fixed in the files.
3. Prove the laptop: `npm install`, `npx tsc --noEmit -p .`, `npm run join:check`, `node tests/hygiene.js`, then one full
   `npm test`, timed. Write the time below, under "Learned on the way".
4. Prove what its token can't do: on a throwaway branch, change one comment in a file under `.github/workflows/` and push.
   GitHub must refuse it. Then tell V to suspend the Claude app (OWNER.md, "Now", 1).
5. A second copy of `private/`, in a private repository of its own (OWNER.md, "Now", 2; NEW-430).
6. The first change: the unit in the heading of All-Time Bests (NEW-407; V, 2026-12-22), one small release, 2.95.6,
   from start to live. The row says the rule to build and the test to start from.

## Next, in order

1. On V's go, which he had not given when this was written: 2.95.7, two small faults that change or lose what was typed
   (NEW-420, NEW-421); 2.95.8, the one rule for a week (NEW-396); 2.95.9, what an exercise asks today (NEW-413), if he
   says the gray reps should be today's target. Each a release of its own; none stores anything new
   (`private/week-and-machine-plan.md`). V was first told these as 2.95.6 to 2.95.8, before the first change took 2.95.6.
2. The rest of V's project, from his data export, into `private/archive/` (NEW-431). Before 2.96, which needs the designs
   of the saving.
3. 2.96, one way of saving. It waits on step 2, a backup file from each phone, and V's go. It keeps what reads an old
   account (NEW-394).
4. The updates left, one a release: NEW-375, and NEW-378 with the security check.
5. 2.97, then 2.98 with machines (NEW-402).

## Waiting on V

The main ones; PENDING.md, "Decisions waiting on V", and OWNER.md have them all.

- His go for the two faults and the week rule, and yes or no on the gray reps (NEW-413).
- A backup file exported from each phone, and his go for 2.96 (OWNER.md).
- A second company's AI on the saving stack (NEW-380); the first page's line (NEW-358).
- Code scanning's list (NEW-391): he sees it, then dismisses the false alarms on GitHub.
- The leak plan read (NEW-347); D5, E1, E3, D6, the rate-limits screenshot; the 2.93 phone check (OWNER.md).
- The eight accounts still on the old format are all kept until he says otherwise (V, 2026-12-22; NEW-394).

## What the laptop's token can't do

- Change a workflow file, or merge a pull request that does: V does those on GitHub himself (NEW-385). The update bot's
  pull requests for GitHub's own actions are of this kind.
- Read check runs: read the run's jobs instead (CLAUDE.md, Releasing).
- Stop a run or run it again: V does, on the run's page. An older run of `main` may simply finish.
- See any other private repository (`ironlog-notes` aside, once V adds it). It ends about 2027-03-21.
- Approve a release. V does, on its run: **Review deployments**, then **Approve and deploy**.

## Learned on the way

- `scripts/backup.js` changed: `scripts/private-backup.yml` must name the new commit and fingerprint (`tests/hygiene.js`
  16 fails until it does), and V pastes the job again. Merge such a change with a merge commit, so the commit stays.
- Before a push, run every suite that names a word, field, button or package the release touches. Each of the first
  runs that failed on GitHub (2.95, 2.95.1, 2.95.3) failed in a suite not run here first.
- A full run takes hours on two cores, so the cloud workspace ran only the suites touched. The laptop should run all of
  them before every push (V, 2026-11-06); time it once and say so here.
- The claims check before every message that says live, fixed or done. It found a wrong name in 2.95.2 the day it went
  out.
- The update bot's changes are made again on the next release's branch, never merged alone. The account's library
  comes alone.
- Never run Prettier on an old test file: it lays the whole file out again. `src/` is held to it.
- A pull request's jobs: `gh run list --branch <branch>` and `gh run view <id>`. Merge with the tested commit named
  (`-f sha=`), then wait for `main`'s own run and its `live` job, which asks the site itself, before saying live.
- GitHub starts scheduled jobs hours late, most days between late morning and mid-afternoon.
