# Handoff

One page, replaced in place at the end of every session. It says where the work stands; PENDING.md says what is open.

## Who changes the code

One Claude at a time. Today that is the claude.ai chat "Ironlog build chat setup". Claude Code on V's laptop
(`~/ironlog`, Ubuntu 26.04 inside Windows, VS Code, Node 22, Chromium and WebKit installed) takes over when the backups
run (NEW-345) and the live site can only be changed through `main` (NEW-389). Its access was cut down and `main`'s
ruleset checked on 2026-12-21 (NEW-385, NEW-386, NEW-360). Until this
paragraph says it has, nothing is changed from there. Other chats may review; what they say goes in `docs/REVIEWS.md`.

V is not a programmer. He reads plain words, version numbers and button names, never file names or tracker numbers.

## Where things stand

- 2.92 to 2.95.5 are live (2.95.4 on 2026-12-22 at 09:18 PT, pull request #161, build r148; 2.95.5 at 09:21, #162,
  build r149), which ends Stack 1.
- `docs/OPERATIONS.md` was read through on 2026-12-21. Its gaps each have a row.

## Next, in order

1. The backups run nightly in V's private repository `ironlog-backups` since 2026-12-22 (NEW-384). Claude can't see that
   repository, on purpose: the date of the newest green run V showed goes in `docs/OPERATIONS.md` ("Backup last
   seen"), again every 14 days. Next for it: a login that can only read (NEW-388).
2. The live site published by GitHub from `main` alone, once V approves, and the preview on its own address (NEW-389,
   NEW-390): live since 2.95.4, published by its own job while the source was still the branch. His steps 6 to 8 are
   done, and the laptop's push to `gh-pages` changed nothing (2026-12-22). Claude's trial got through one way, a
   workflow that names another environment, so NEW-395 waits on V's answer.
3. The laptop proved: the type check, `npm run join:check`, `tests/hygiene.js`, then one full `npm test`, timed.
4. The laptop's first change: the unit in All-Time Bests' heading (NEW-407; V, 2026-12-22). Not built here on purpose.
5. On V's go to the plan (claude/ironlog-week-and-machine-plan.md in the project): two small faults that change or lose
   what was typed (NEW-420, NEW-421), then the one rule for a week (NEW-396), then what an exercise asks today (NEW-413),
   proposed as 2.95.6, 2.95.7 and 2.95.8.
   Each a release of its own; none stores anything new. Only then 2.96, one way of saving. Machines (NEW-402) in 2.98.
6. 2.96 waits on a backup file from each phone; the first nightly backup has run. It keeps what reads an old account (NEW-394).
7. The updates left, one a release: NEW-375, and NEW-378 with the security check.

## Waiting on V

- His go to the plan of 2026-12-22, and one answer in it: should the gray reps be today's target (NEW-413).
- A backup file exported from each phone, and his go for 2.96 (OWNER.md).
- A second company's AI on Stack 2 (NEW-380); the first page's line (NEW-358).
- The live site's lock: his answer to NEW-395, then deleting the trial's environment and branch (OWNER.md, step 9).
- The eight accounts still on the old format are all kept until he says otherwise (V, 2026-12-22; NEW-394). 2.96 keeps what
  reads them.
- Code scanning's list (NEW-391): he reads it, then dismisses the false alarms on GitHub.
- The leak plan read (NEW-347); D5, E1, E3, D6, the
  rate-limits screenshot; the 2.93 phone check; deleting the old START-HERE documents (NEW-351).

## His notes that are not in this repository

It is public, so V's plan and notes stay off it: `private/` (ignored by git) holds the master plan (the order and what
each release holds), the walkthrough of his 172 items, and the Stack 1 reports. Read the plan before planning any
release. Never copy from `private/` into a tracked file, a commit message or a pull request.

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
- A pull request's jobs: `gh run list --branch <branch>` and `gh run view <id>`; the laptop's token can't read
  check-runs, and can't push a change to a workflow (NEW-385). Merge with the tested
  commit named (`-f sha=`), then wait for `main`'s own run and its `live` job, which asks the site itself, before saying live.
