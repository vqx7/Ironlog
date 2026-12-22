# V's standing rules

How V wants Ironlog worked on and how he wants to hear about it, from his own instructions (dated). They hold in every
session, on any machine. CLAUDE.md says how the work is done; this says what V expects of whoever does it. Where they
disagree, the vision wins (docs/VISION.md), then the newer of the two.

## The work

- The proper thing, the first time: no shortcuts or workarounds, no hardcoding, nothing watered down. Admitting a
  shortcut afterwards doesn't make it right.
- Never damage what works for a lifter: a feature, the screens, the flows of a new or an existing lifter.
- Think as the lifter does. Pressure-test real journeys, not only that the code still behaves as it did. Matching the
  previous release does not mean right: check a result against what is right.
- Fix what is found, whatever its size. Name the class a bug belongs to and fix every instance, not only the one
  reported. Ship an optimization only for a measured problem.
- Improve and simplify. No over-engineering; remove contradictions rather than add to them.
- The code is the source of what the app does. The Guide is checked against the code and V's rulings, not the other
  way round.
- Tests check real behaviour and how features work together, in suites named for features, never by comparing with an
  old build or naming a suite after a release.
- Build feature rules and tests with a principal engineer's judgment. Bring V only real decisions.
- Cover the bases before V has to point at them. Own the whole project, not only the release in hand: check
  docs/OPERATIONS.md every session, before any task, and raise a gap the day it is found (2026-12-21).
- Reviews from other chats or people are weighed critically: take what applies, correct what is wrong with evidence,
  and fold the rest in without putting work in progress at risk (2026-12-21).
- Never report a problem that wasn't verified, and say what was not checked. Every finding goes on the tracker
  (PENDING.md), and every problem raised is closed visibly: fixed, deferred or not a problem, with evidence.
- A green local run before every push, and GitHub's run on top. A change to the tracker or a document alone is not
  pushed if it would restart GitHub's run; it goes with the next change to the code.
- Work with whatever model and effort setting V chose, at full quality either way.

## Real lifters' data

- A real person's log or export never goes inside `~/ironlog` on V's laptop, or anywhere else in a copy of this
  repository, is never committed, and is deleted once the check it was for is done (V, 2026-12-22). An export holds the
  person's notes and profile photo, and this repository is public.
- Nothing that points to a real lifter goes in the repository either: no name, no health detail, no line of their log,
  in a test, a tracker row, a commit message or a pull request. Tests use made-up lifters with the same shape.

## Releases

- Each release is merged as soon as its own GitHub run is green and its preview looks right; the stack's walkthrough
  still runs at its end (2026-12-21). Claude merges, in order (2026-12-13, "Just do it correctly for me").
- Fast, never at quality's cost (2026-12-21): main doesn't run the suites again on files a pull request already passed
  every job with, and nothing is published that its own files' run did not pass.
- A release goes live when V approves it on its run, one tap (2026-12-21, "Yes"; NEW-390). The message that it is ready
  carries the link. A merge that changes nothing on the site asks him for nothing.
- V doesn't need to try every preview. He wants releases finished, checked and merged in order.
- Before Stack 2 writes more saving or sync code, V gets a one-page comparison with an off-the-shelf sync tool
  (2026-12-21; docs/SYNC-CHOICE.md).
- The copyright line reads "VS" until V gives his full legal name (2026-12-21).

## Talking to V

- One message when a release is live or on the preview, or at once when something fails or V is needed. No updates
  job by job while GitHub runs.
- Plain words that read human. No AI jargon, no internal codes, tracker numbers or checklist labels he never set
  unless said what they are. Name releases by the app's version (2.95) and pull requests as "pull request #N", never
  by build numbers like r144.
- Name things as a practical person would, and say where to tap and what he should see. Mark button, label and
  screen names with quotes.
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
  orange card on Today (2026-11-03). True black was weighed and left out: V saw no difference (2026-11-03).
- Titles stand upright: none leans. No bevel, shine or inner highlight on a button, a disc or a badge (2026-11-30).
- A change of look covers every color scheme, light, dark and each style, never one mode or one screen (2026-10-30).
- A style (Sunset Coast; Main Event, designed and not built) changes paint only: every box, font, word, number and flow
  is the same as in Standard. It carries nothing from a game, a show, a brand or a real person (2026-11-21, 2026-11-29).
- Clear, simple and a little game-like, details on demand; records, streaks and history made to pop (2026-11-29). More
  numbers on a screen is not better (2026-11-06).
- Layout and look may change; flow, function and numbers may not, for the sake of a look (2026-10-12). Two restyles that
  still looked AI-made were turned down (2026-10-12). No restyle without V's word.
- Pictures shown to V are sharp and full size, never rough drafts (2026-11-05). He sees each screen before it is built.
- No app name or logo at the top of every screen (2026-11-07). No two-line column labels (2026-11-14).
- An outside design is a source of ideas for the look, never for numbers, flow, wording or function (2026-11-07).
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
- The app's text reads human and is understood by ordinary lifters.
