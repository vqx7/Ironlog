# Handoff

One page, replaced in place at the end of every session. It says where the work stands; PENDING.md says what is open.

## Who changes the code

One Claude at a time. Today that is the claude.ai chat "Ironlog build chat setup". Claude Code on V's laptop
(`~/ironlog`, Ubuntu 26.04 inside Windows, VS Code, Node 22, Chromium and WebKit installed) takes over when its access is
cut down (NEW-385, NEW-386), the backups run (NEW-345) and V has confirmed main's protection (NEW-360). Until this
paragraph says it has, nothing is changed from there. Other chats may review; what they say goes in `docs/REVIEWS.md`.

V is not a programmer. He reads plain words, version numbers and button names, never file names or tracker numbers.

## Where things stand

- 2.92 to 2.95.3 are live (2.95.3 on 2026-12-21 at 19:32 PT, pull request #157, build r147).
- Stack 1 is finished except the preview's own address, which waits on V's steps (items 23 and 84).
- `docs/OPERATIONS.md` was read through on 2026-12-21. Its gaps each have a row.

## Next, in order

1. The backups: V says where they are kept (NEW-384), the steps in OWNER.md follow it, V adds the two secrets, Claude
   runs the first one and records its link.
2. The laptop cut down to Ironlog alone (NEW-385, NEW-386), and main's protection confirmed (NEW-360).
3. The laptop proved: the type check, `npm run join:check`, `tests/hygiene.js`, then one full `npm test`, timed.
4. V's answers, below. Without them nothing in Stack 2 (2.96, one way of saving) starts.
5. If V says yes to NEW-381, the whole-app walkthrough comes before 2.96.
6. The updates left, one a release: NEW-375, and NEW-378 with the security check.

## Waiting on V

- Where the backups are kept (NEW-384), then their two secrets (OWNER.md, Backups). Before 2.96.
- Keep our own sync, or a ready-made tool: `docs/SYNC-CHOICE.md` recommends ours (NEW-356). Before 2.96.
- A backup file exported from each phone, and his go for 2.96 (OWNER.md).
- The whole-app walkthrough first (NEW-381); a second company's AI on Stack 2 (NEW-380); the first page's line (NEW-358).
- Main's protection screenshot (NEW-360); the leak plan read (NEW-347); the preview's steps; D5, E1, E3, D6, the
  rate-limits screenshot; the 2.93 phone check; deleting the old START-HERE documents (NEW-351).

## His notes that are not in this repository

It is public, so V's plan and notes stay off it: `private/` (ignored by git) holds the master plan (the order and what
each release holds), the walkthrough of his 172 items, and the Stack 1 reports. Read the plan before planning any
release. Never copy from `private/` into a tracked file, a commit message or a pull request.

## Learned on the way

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
  commit named (`-f sha=`), then wait for `main`'s own run and the build on `gh-pages` before saying live.
