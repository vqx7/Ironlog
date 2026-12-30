# Glossary: one word for one thing

The words Ironlog uses on screen, each for one thing, with the words it never uses for it (2.92; master plan, Change 7;
items 9, 96, 110 and 117). Every line the app shows is written in these words: the one-author rewrite of each screen
(Stack 5) and the message registry (2.94) follow this list, and `tests/wording.js` section 11 counts every break still in
the app as a number that may only fall. A term's **Code** names where the app works it out, so the word and the number
behind it stay one thing; `tests/hygiene.js` checks that each name there is still in `src/app/`.

How the app writes: US spelling ("gray", "color", "license"); names in Apple's title style ("Reps in Reserve", "Save for
Later"); no brackets around an aside, no explanatory tail after a label ("New Machine", never "New Machine, starting
fresh"), no coined phrases, no "as shown" or any shorthand for which numbers are recorded: say them; dates with no comma
after the day ("Tue Sep 22, 2026"); "lb" and "kg", never
"lbs" or "kgs"; numbers with their unit on one line.

The test for every line (V, 2026-12-28): would one lifter say this to another? Does it say which lift, how much and what to
do next, wherever the app knows it? Is it clear at a glance between sets, to a beginner too? Casual, clear and specific,
never cute, never vague ("do more"), never a literal reading of the rule behind it.

| Say | Never say | What it is | Code |
|---|---|---|---|
| workout | session (on screen) | One visit's lifting, planned or not, from its first set to **Complete Workout** | `startSession`, `finishNow` |
| Complete Workout | finish, done (for a workout) | The button that saves a workout: at once with every set checked off, else after its list of what is done and what is left | `finishNow` |
| set | | One go at an exercise: a load and the reps done | `prOfSet` |
| working set | | A set that counts toward the numbers: not a warm-up, drop or missed set | `isHardIn` |
| check off | tick | Marking a set done with its checkmark | `finishNow` |
| weight | load (in a sentence) | What a lift is done at. "Load" stays in the names **Load Step**, **Load Jump %** and suggested load | `greyWIn` |
| hard set | | A working set within 4 reps of failure; every working set, where sets aren't rated. Said only where a rating says a set was not one | `hardCredit` |
| warm-up set | ramp-up (on screen) | A lighter set before the working sets; counts nowhere. Last time's come back over the first set by themselves | `isHardIn`, `lastWarmsIn` |
| drop set | | A set at about 75% straight after one, half a weekly set; never a PR or target | `isHardIn` |
| missed set | failed set, 0-rep set | A set checked off at 0 reps: kept and shown, counts toward no volume, PR or target | `setsHeldTo` |
| usual | normal, typical | The load and reps a lift is held to: its plan's, else what it usually does | `atUsualLoad`, `atUsualWork` |
| target | goal (for one workout), what was asked | What a lift's next workout asks: a load and the reps over its sets | `setsHeldTo` |
| no target | tracked only, nothing to beat | A muscle or a lift that is counted and shown, with nothing to reach | `hasTargetIn` |
| suggested load | recommended load, prefill | The app's load for a row, shown in gray until typed or checked off | `greyWIn` |
| goal | | A lift's longer aim the lifter sets (Work Toward) | `withinReachIn` |
| PR | record (alone), personal best | A set stronger than every earlier one; its kind is said: **Weight PR**, **Rep PR**, **Best Estimate** | `prOfSet` |
| All-Time Bests | | The board of each lift's best set ever, and the best since a long break beside it | `allTimeBestsIn`, `sinceLongBreak` |
| weekly sets | volume (on screen), hard sets | Working sets a muscle gets in a week, against its weekly target | `hasTargetIn`, `onTarget` |
| weight lifted | tonnage, volume load | Load times reps, week by week; a bodyweight lift counts its share of the weigh-in of its day | `tonnageIn`, `bwAtIn` |
| streak | | Weeks in a row that met the plan's week | `weekStreakIn`, `weekNeedIn` |
| week | | Seven days from the day the lifter's week starts | `weekStartIn` |
| deload | lighter week (on screen) | A planned lighter week, or a day of one; a single workout made lighter is tagged Lighter | `lighterOfferIn`, `easyTag` |
| break | time off | Days set with **Take a Break**: a deload, rest or an injury | `cleanBreaks` |
| routine | program, plan (for the routine itself) | The plan of workouts a lifter follows; Plan is its tab | `activeRoutineIn` |
| Freestyle | blank workout, blank session | A workout not tied to a day of the routine | `liftReadIn` |
| Set Style | method, scheme, progression type | What a lift's sets are filled in as: **Straight Sets**, **Top Set + Back-Offs**, **Pyramid**, **5/3/1** or **Custom**; a start, never a mode | `fillStyle`, `styleOf` |
| different sets | set group, block, row (on screen) | A line of a lift's plan that asks other reps or another load than the rest: "Set 1", "Sets 2-4" | `leadOf`, `sourceOf` |
| All-Out Last Set | AMRAP, top set, plus set | A last set for as many good reps as there are, written "5+" | `outSays`, `allOutWords` |
| Training Max | plan max, TM, 1RM (for this) | What a lift's percentages are of: about 90% of its best, moved by the app once a round | `planNowIn`, `maxStart` |
| week (of a plan) | cycle, phase, microcycle | One of the weeks a lift's plan has, done in turn: "Week 2 of 3" | `weeksOf` |
| load step | increment | How far a lift's load moves at a time | `stepLoadIn` |
| Heaviest Available | max load | The heaviest the lifter's gym has for a lift; on a pull-up or a dip, where a weight is added to the body, **Heaviest Added** | `liftMax` |
| Back Up to a File | export, Export Backup | The whole log as a file, kept wherever the lifter saves it | `export` |
| machine | | A machine, cable or Smith station, by the name the lifter gives it | `machineInUseIn` |
| join, separate | merge, combine, link, split | Two of a lift's machines the lifter says are one, and one taken apart again | `machineOf`, `machinesJoined` |
| equipment | | What a lift that is not a machine lift is done on (a bench, a station, a set of dumbbells, a gym), by the name the lifter gives it | `gearWord`, `machineInUseIn` |
| variation | copy, alias | A lift made from another with **Make a Variation**: Separate, or counting with it | `liftOfIn`, `itemNameIn` |
| effort | intensity, RPE (with RIR off), in the tank | How hard a set was, said as reps to spare, shown only with Reps in Reserve on | `effScaleOf` |
| Reps in Reserve | RIR (outside its own setting) | How many more reps a lifter could have done when a set ended | `rirEffIn` |
| ▲ ▼ ▬ • | "Up ·", "no clear change", "too early to call", "nothing going up" | Which way a lift, a muscle or the next part of a line goes, beside its own sets: up in green, down in amber, no gain in 8 weeks or more in gray, and a gray dot where the app can't tell yet (V, 2026-12-28: symbols and colors where the meaning is plain). VoiceOver reads the word | `dirMark`, `DIR_ICON` |
| no gain | stalled, stuck, plateaued | A lift being trained whose line over its last weeks rules out a gain of 3% | `trendSaid`, `LINE` |
| stronger, weaker | strength rising, losing strength, going up (of a muscle) | Which way a muscle is going, by its lifts | `wordOfLifts` |
| go easy on | protect | What an injury does to an area: **Go Easy on My Shoulder** | `cleanBreaks` |
| Progress | | Stats' opening: the lifts going up, each from its first best set to its latest | `liftsMovingIn`, `cameSaid` |
| Where to Focus | lagging muscle, weak point | A muscle that needs work, when one does: short of its sets, falling, or with no gain while the others gain clearly more | `weakSpotsIn`, `weakLineOfIn` |
| Rewards | achievements, badges, trophies | What a lifter has earned and what comes next: PRs, bests and the streak | `rewardsIn`, `crossedIn` |
| page (a lift's, a muscle's) | card (for these), detail | Everything about one lift or one muscle: its chart, bests, every workout, what to do | `liftPage`, `musclePage` |
| your account | cloud, sync | Where a signed-in lifter's log is saved beside the phone | `acct`, `acctSheet` |
| Recently Deleted | trash, bin | Deletions kept 30 days to restore | `TRASH_DAYS` |
| section | card, panel, widget | A part of a tab under its title: a tap folds it, a hold drags it, **Edit Sections** moves or hides it | `SECTIONS`, `layoutOf` |
| Swap For | replace, substitute | The three closest exercises to do instead, today only; **Another Lift** opens the whole list | `closestTo` |
| ~N min | about N minutes | A workout's time estimate | `estMin` |

What 2.92 found in the app's words, as counts the wording test holds and that may only fall: 243 "session" where this
list says "workout", 258 bracketed asides (115 of them in the Guide), 31 British spellings and 6 "as shown". The
message registry (2.94) and each screen's rewrite (Stack 5) bring them down.
After 2.94's message rewrite: 227 "session", 254 bracketed asides, 29 British spellings and no "as shown".
After 3.0's wording pass: 47 bracketed asides, counted on 2026-12-28 as `tests/wording.js` 11 counts them. The other
counts were not taken again that day, and the suite's ceilings are lowered to what 3.0 has with its older suites.
