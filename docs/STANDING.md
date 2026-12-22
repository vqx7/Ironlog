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

## The app's own words

- Labels and options name the thing plainly, with no explanatory tail ("New machine", not "A new one, starting
  fresh").
- No bracketed or parenthetical asides in the app's text ("RPE 5 to 10", not "RPE (5 to 10, in halves)").
- The app's text reads human and is understood by ordinary lifters.
