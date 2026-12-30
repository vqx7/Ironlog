# V's standing rules

How V wants Ironlog worked on and how he wants to hear about it, from his own instructions (dated). They hold in every
session, on any machine. CLAUDE.md says how the work is done; this says what V expects of whoever does it. Where they
disagree, the vision wins (docs/VISION.md), then the newer of the two.

## The work

- The proper thing, the first time: no shortcuts or workarounds, no hardcoding, nothing watered down. Admitting a
  shortcut afterwards doesn't make it right.
- Never damage what works for a lifter: a feature, the screens, the flows of a new or an existing lifter.
- **Nothing a lifter can do or see today goes, or gets harder to reach, unless V has said yes to that very thing**
  (2026-12-25). A redrawn screen comes with a list, read from the code, of everything on the old one and where it is on the
  new one; what would go, or sit a tap further away, is named to him first. Naming it is not enough: he gets the case for
  it, which is what he decided or asked about it before and when, why it should change now or which larger change brings
  it, what a lifter loses, and what does the job instead in a real workout. No case, and it stays (V, 2026-12-25).
- **No common gym action takes more taps than in the release before** (V, 2026-12-27). What a lifter does in a workout,
  or on most training days, is counted by its real buttons against the live app (`tests/taps.js`, which fails when one
  gets longer). Lifts are done in any order, and a set is marked a warm-up in one tap. What is done often is in sight, not
  behind other taps (V, 2026-12-28).
- **The questions the app answers** (V, 2026-12-27), by which every screen and release is judged. At the gym: what to
  do today (planned, suggested, last time), and what was done. Afterward: how the lifter is growing, by results and not
  by attendance, and where to focus. And the same asked as different lifters, before, during and after a workout.
  Streaks, attendance and titles stay, after results (docs/RULES.md, A and B).
- **Every page, button and line is there for a need a lifter has** (V, 2026-12-27), takes its number from the one place
  that works it out, and leads somewhere that follows from it. The app is judged as a whole, by a lifter's journeys
  across its screens (first open, a plan, a workout, its recap, Stats, History, a break, coming back), not page by page.
- Think as the lifter does. Pressure-test real journeys, not only that the code still behaves as it did. Matching the
  previous release does not mean right: check a result against what is right.
- Fix what is found, whatever its size. Name the class a bug belongs to and fix every instance, not only the one
  reported. Ship an optimization only for a measured problem.
- No slap-on fixes, in proposals or in code (V, 2026-12-23). Before a fix is built, its PENDING.md row answers five
  questions from the code, a few lines each: what is the cause, not the symptom? Which places decide this same fact, and
  which one keeps the job? How does the fix make the fault impossible, rather than handled? What old code gets deleted?
  Where else does this kind of fault exist? A fix that adds an exception, or leaves two places deciding one fact, is
  redesigned before it is built.
- The five questions apply to every fix, small corrections and fixes to one's own work included (V, 2026-12-23). When a
  fix touches only the case that was shown, stop and ask what else has the same problem; then fix the cause, or add a
  test that covers them all.
- Improve and simplify. No over-engineering; remove contradictions rather than add to them.
- The code is the source of what the app does. The Guide is checked against the code and V's rulings, not the other
  way round.
- Ironlog serves all lifters, with a focus on intermediate and experienced ones. Every number and suggestion must hold up
  against research, real training plans and real practice, and make sense to the lifter who sees it, at every weight and on
  all equipment. Passing the app's own tests isn't enough (V, 2026-12-26). No number is taken as given, V's own and
  Claude's included; where there is no study, common sense, and it is said to be that (V, 2026-12-26).
- Tests check real behaviour and how features work together, in suites named for features, never by comparing with an
  old build or naming a suite after a release.
- **A standing test judges the advice itself** (V, 2026-12-28): what a lifter who follows it for weeks is told, held
  against limits set from research and practice, not from the app's own code (`tests/sense.js`; docs/EVIDENCE.md). A
  test kept or added protects something a lifter would notice.
- One suite for each part of the app (V, 2026-12-27): a new check goes into the suite of the part it checks, never into
  a new file for a release. An older file is kept, joined into its part's suite or removed, each with what covers it
  instead, and nothing that protects a number, a saved log, syncing or security is given up for fewer lines.
- Build feature rules and tests with a principal engineer's judgment. Bring V only real decisions.
- Cover the bases before V has to point at them. Own the whole project, not only the release in hand: check
  docs/OPERATIONS.md every session, before any task, and raise a gap the day it is found (2026-12-21).
- Reviews from other chats or people are weighed critically: take what applies, correct what is wrong with evidence,
  and fold the rest in without putting work in progress at risk (2026-12-21).
- Never report a problem that wasn't verified, and say what was not checked. Every finding goes on the tracker
  (PENDING.md), and every problem raised is closed visibly: fixed, deferred or not a problem, with evidence.
- A fault isn't recorded until the script that shows it is saved in `tests/repro` with a made-up lifter, or its row
  gives the exact steps (2026-12-23).
- Before a push, the type check, `join:check`, hygiene and every suite the change touches, once, on the packaged copy
  lifters get (V, 2026-12-27; on the source as well before). The full `npm test` on the laptop is no longer required. GitHub's full run in both browsers stays
  the gate, and nothing goes live with a failing test (V, 2026-12-23, replacing the full local run before every push). A
  change to the tracker or a document alone is not pushed if it would restart GitHub's run; it goes with the next change
  to the code.
- One push, checked here first: every suite and record a change touches is gone through, not only the ones that failed
  last time. A test earns its run by finding what no other does. Right after 2.97 the ones that don't are cut, each
  named with what covers it, and V sees that list first (V, 2026-12-26).
- Work with whatever model and effort setting V chose, at full quality either way.

## Real lifters' data

- A real person's log or export goes only in `~/ironlog-logs` on V's laptop, outside the repository. It never goes inside
  `~/ironlog` or any other copy of this repository, is never committed, and is deleted once the check it was for is done
  (V, 2026-12-22). An export holds the person's notes and profile photo, and this repository is public.
- Nothing that points to a real lifter goes in the repository either: no name, no health detail, no line of their log,
  in a test, a tracker row, a commit message or a pull request. Tests use made-up lifters with the same shape.
- Nobody but V sees any mention of the people in V's life, even without a name, or anything very personal about V
  (V, 2026-12-23). It holds for every file here, comments and the tracker included, and for commit messages and pull
  requests. Say "a lifter" or "a tester", put what they said in our own words, never quoted, and leave out the loads,
  dates and notes of a real person's log. General wording ("before friends sign up") is fine. `tests/hygiene.js`,
  section 18, checks the files and the commit messages not yet pushed; a pull request's text is checked by whoever
  writes it.

## Releases

- **V merges each release himself; Claude merges nothing** (2026-12-23, replacing 2026-12-13 and 2026-12-21). Claude says
  when its GitHub run is green, what changed and what wasn't checked. An "ok" to a status is not a yes to merge.
- **How a release goes** (V, 2026-12-27): one design V says yes to, its contents closed when the building starts, one
  build, one review, one push with one full run, one preview, one merge. What is found later goes to the next main
  release, unless it loses a log, gives wrong advice or blocks a workout. The checks stay; repeated runs and repeated
  reviews go.
- Every check on a pull request is read as it lands, the code scanner and the others as well as the tests, and a red
  one is seen to without V pointing at it (V, 2026-12-27).
- A preview goes to V when it is ready to merge, not before (2026-12-28). He judges by the preview: no finish date or
  time is given to him. A thing is called fixed once it was tried in that very copy (2026-12-28).
- Fast, never at quality's cost (2026-12-21): main doesn't run the suites again on files a pull request already passed
  every job with, and nothing is published that its own files' run did not pass.
- A release goes live when V approves it on its run, one tap (2026-12-21, "Yes"; NEW-390). The message that it is ready
  carries the link. A merge that changes nothing on the site asks him for nothing.
- No pull request is opened as a draft (2026-11-07).
- V doesn't need to try every preview. He wants releases finished, checked and merged in order.
- Ironlog keeps its own saving and sync: compared with an off-the-shelf tool and decided by V (2026-12-22;
  docs/SYNC-CHOICE.md).
- The copyright line reads "VS" until V gives his full legal name (2026-12-21).

## Talking to V

- One message when a release is live or on the preview, or at once when something fails or V is needed. No updates
  job by job while GitHub runs.
- While building, one plain line each time a step is finished or something fails, saying how many are done and what is
  next: "2 of 6 done: All-Time Bests units, tests pass. Next: plus and minus." No commands, code or tracker numbers
  (2026-12-23).
- Plain words that read human. No AI jargon, no internal codes, tracker numbers or checklist labels he never set
  unless said what they are. Name releases by the app's version (2.95) and pull requests as "pull request #N", never
  by build numbers like r144.
- Name things as a practical person would, and say where to tap and what he should see. Mark button, label and
  screen names with quotes.
- A message that asks V to press something on GitHub gives the page, each button in order and the box to tick, and
  only the steps that are truly needed (V, 2026-12-27).
- Questions and recommendations come from a lifter's or an engineer's practical view, with a clear recommended course.
- A bare "ok" from V on an item means he agrees with the recommendation (2026-12-20).
- State the edge of every check: what it covered and what it didn't. Every summary is reconciled with the tracker
  before it goes out.
- Don't apologise with "that's on me"; avoid the mistake.
- A plan or a design is a proposal until V says go. A question from him, a "why" included, is answered and is not a go.

## The look

What V settled, in the design lead's words; docs/RULES.md, section V, holds the rulings each screen keeps.

- Standard: a near-black background, a dark steel main card on Today (white or silver metal in light), an orange accent,
  the tall title font, plain white titles, rounded corners. No texture, atmosphere or heavy glow (2026-10-30). No bright
  orange card on Today (2026-11-03). True black is not built: V saw no difference (2026-11-03); it is asked again with
  3.5.
- Titles stand upright: none leans. No bevel, shine or inner highlight on a button, a disc or a badge (2026-11-30).
- A change of look covers every color scheme, light, dark and each style, never one mode or one screen (2026-10-30).
- A style (Sunset Coast; Main Event was designed, never built, and is dropped: V, 2026-12-29) changes paint only: every box, font, word, number and flow
  is the same as in Standard. It carries nothing from a game, a show, a brand or a real person (2026-11-21, 2026-11-29).
- Clear, simple and a little game-like, details on demand; records, streaks and history made to pop (2026-11-29). More
  numbers on a screen is not better (2026-11-06).
- Layout and look may change; flow, function and numbers may not, for the sake of a look (2026-10-12). Two restyles that
  still looked AI-made were turned down (2026-10-12). No restyle without V's word.
- Pictures shown to V are sharp and full size, never rough drafts (2026-11-05). He sees each screen before it is built.
- Which way a lift or a muscle is going is a mark and a color beside its own sets, not a sentence (2026-12-28).
- No app name or logo at the top of every screen (2026-11-07). No two-line column labels (2026-11-14).
- An outside design is a source of ideas for the look, never for numbers, flow or function (2026-11-07).
- What matters most on a lift's card: last time, the heaviest set, last time's sets, PRs, the target and the suggested
  load. Rest seconds and effort ratings matter less (2026-12-02).
- Rewards are for what a lifter controls: streaks, PRs, targets hit, consistency. Lifetime weight and workout counts are
  not (2026-12-14). A reminder is gentle, easy to close, and never a nuisance (2026-12-22).

## The app's own words

- Labels and options name the thing plainly, with no explanatory tail ("New machine", not "A new one, starting
  fresh").
- No bracketed or parenthetical asides in the app's text ("RPE 5 to 10", not "RPE (5 to 10, in halves)").
- Fragments are fine; longer or fuller sentences are not an improvement (2026-11-08). No needless "you" ("only count",
  not "you only count"; 2026-11-10). No taglines (2026-10-03).
- Never "as shown" or any shorthand for which numbers are saved: say the target, or last time (2026-12-14).
- Tips say "rule of thumb", and the studies stay in the Guide (2026-11-08).
- The app's text reads human and is understood by ordinary lifters: casual, clear, the way one lifter says it to
  another, and specific. "Do more" says nothing; "Try 12 sets a week" does (V, 2026-12-28).
