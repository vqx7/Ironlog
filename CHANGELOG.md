# What changed

Each release published live, newest first, in plain words. From 2.95.1 each is tagged in git with its version
(`v2.95.1`) when it goes live; 2.92 to 2.95 are known by their pull requests (#140 to #143). Earlier releases are
described in `docs/ARCHIVE.md` and the tracker's history.

## 3.1

Your workout, your way. Every page can be laid out by you again, and the exercise you are on tells you more with less tapping. The weights and
targets are 3.0's, but for plans made from an imported log.

- **Every page is yours to lay out.** Hold a section's title on "Today" or "Stats" and drag it. "Edit Sections" is at the bottom of
  every tab, "Plan" and "Settings" too, with a grip, up and down buttons and a switch for each section. "Default Layout" puts back that tab
  alone, with "Undo".
- **A section stays open or folded as you left it**, on that phone. Before, each one folded again every time the app opened. Today's
  exercises, under "Workout Preview", can be folded too.
- **On "Plan", hold a day to move the whole workout**, rest days staying where they are, and hold an exercise in "Exercise Library" to drag it
  into a day. "+", "Move To" and "Day Options" still do the same jobs. An open exercise has up and down buttons.
- **An order made in 2.98 or 3.0 is used as it is.** 3.0 dropped the order of "Plan", and put "Consistency" back under "Body" on "Stats" each
  time it was moved above it.
- **Your warm-ups come back.** The ones you did last time on that day of your plan wait in one line above the first set, with their weights and
  reps. One check logs them all; a tap on the line opens them. Any as heavy as today's first set wait until the weight is back up, so a deload
  has the lighter ones. If you never warm up on an exercise, there is no line.
- **A set's number looks like the button it is**: one tap makes the set a warm-up. That no longer uses up one of your planned sets.
- **"185×9 is a PR"** stands beside an exercise's heaviest set when today's target, or one more rep, would be one. It goes once the PR is made or out of reach.
- **The exercise's name stays at the top while you scroll its sets**, with its menu. A message no longer covers it.
- **"Swap For" comes first in an exercise's menu**, with the three closest exercises: two taps, with "Undo". "Another Lift" opens the whole list.
- **An injury is one line on "Today"**: "Knee, since Dec 9". It opens with a tap, on the day it starts, and when it is time to say how it feels, so "It's
  Better" is one tap more on the days between.
- **A log from another app is read fairly.** The plan made from it takes its sets and reps from your last six workouts of an exercise, not
  only the latest, and leaves out warm-ups the other app didn't mark. Your weeks before your first workout on a plan are not
  held to it, so nothing you did before is called missed, and neither is Monday when you start on a Wednesday.
- **Your first weigh-in counts for the pull-ups, dips and push-ups you did before it.** Weight lifted in those weeks goes up once, and the message says so. PRs don't change.
- **"Push Me to Progress" off sets no weekly targets either.** "Stats" and "Plan" show your sets with nothing called missed or below target. A target you typed still counts.
- **"No gain" waits 8 weeks after a PR.** Before, an exercise could set a PR and still be offered "Back Off" the next week.
- **"Same 9, 8, 8 for 3 workouts in a row" says up to which day** when you've had a lower one since, and where reps past the top of your range
  don't count toward a target, it says so beside the target.
- Searching for an exercise lists names that match first: "chin" finds "Chin-Up", not every machine. "Next step up" in "Weight and Equipment" goes by your
  working weight during warm-ups. "Back Off" names the weight it goes to.
- An exercise dragged by its handle in a workout stays under your finger wherever you are on the page, and the first tap after a drag works.

Nothing you could do in 3.0 is gone. A phone still on 3.0 is asked to update once you move a part of "Plan" or hide a section 3.0 can't, so it
can't undo it.

## 3.0

Every screen drawn again as one app, and every line in it worded again. The weights and targets are 2.98's, but for exercises that
got stuck on a weight; what "Stats" says to focus on is new.

- **"Today" shows the workout to do next**, with "Start Workout" and "Change" for the other ways to train: another day of your
  plan, "Short on Time", "Limited Equipment", "Pick for Me", "Freestyle" and "Log Cardio". One message at a time shows in its card, over "Start Workout", with its own buttons: weeks since your last workout,
  a workout not done in full for a while, a deload worth taking, "Only on this phone". A day already trained says "Done".
- **In a workout, the exercise you are on is open.** Each one ahead is a line with its target and next set, ready to tick, in
  any order. A set's number marks it a warm-up in one tap. "Mark All Done" logs every set left of an exercise.
- **"Complete Workout"** saves at once when every set is done. With sets left, it lists what is done and what is left first.
  The recap then says what you did, each exercise once, and what you won: "16 sets, all hard, 1 missed" if you rated them,
  "16 sets" if you didn't. A change you made to the workout is asked about once for your plan, each change by itself.
- **"+ Partials" and "Left and Right"** are over the keypad while you type reps, and in the exercise's menu. Partials are
  kept beside the set and never count toward a target, a PR or weight lifted. With two sides, the weaker one is the set's reps.
- **Every exercise has a page**: its chart, its PRs, every workout, its notes and what to do next. On a machine exercise it
  shows one machine at a time and says which. Tap its name in "Plan", "Stats" or "History". Muscles have a page too.
- **"Stats" opens with "Progress"**, how far your lifts have come, and **"Where to Focus"**, a muscle that needs work, when
  one does: short of its weekly sets, clearly falling, or clearly behind your others. One muscle falling is put
  down to its own exercises, not to sleep. While you are losing weight, holding a lift counts as the result to want.
  "Consistency", with this week and the streak, is now the last section.
- **An exercise no longer gets stuck on a light weight.** After the same reps three workouts in a row, or on a weight new to you that
  gave fewer reps than your plan, the gray numbers ask for one more rep on every set each workout, until the next weight. When a
  rep doesn't come, they go back to last time's. Before, a curl could go from 20 lb to 25 and back for good.
- **How an exercise or a muscle is going is a mark and a color** where a sentence stood: an arrow up or down, a bar for no gain,
  a gray dot while it can't be told yet.
- **"Rewards"** keeps your PRs, each lift's gain since its start, plates on the bar, goals reached, your streak and a title by
  weeks trained, with what comes next. Everything is counted from your log, so an edit or an import changes it.
- **"Plan" is one page**: the week as seven tiles, each day opening to its exercises and weights, "Day Options" to move, copy,
  rename or rest a day, and the library over the day it adds to.
- **"History"** has a head for each month, chips to narrow it, and "Do Again", "Edit" and "Delete" on each workout. An edit
  saved comes back to its workout.
- **"Settings" is a search and seven pages**: "You", "Your Gym", "Workout", "Look", "Your Data", "Help" and "More". A setting
  is found by the name it had before. None was removed.
- **The first page** shows two example exercises and the ways to start: "Pick a Routine", "Build Your Own", "Import",
  "Log a Workout Now" or the demo. It starts in lb or kg by your phone's region. An imported file that is one week of
  named days becomes a routine.
- A tap on a number you typed selects it, so typing replaces it: reps and sides as weights already did.
- In a superset, the rest starts once the round is done, whichever exercise you do first.
- A tap on "+" or a checkmark as the rest timer comes up lands on the button you meant.
- **Text follows your phone's Text Size.**
- If the app can't start, it says so, with "Try Again" and "Save My Log".
- A message over a sheet stays clear of its buttons, so a tap on "Close" can't land on "Undo". After the app closes in a workout, it
  comes back to the exercise you were on.
- "Settings", the account and the Guide say the same of your email: it signs you in and gets the answer when you report a problem, and
  Resend, the service that sends the emails, sees it. The privacy note adds that a report you send is kept, with your email, in a private
  GitHub repository. "Sign Out" offers to remove note pictures too.
- A second weigh-in on one day says it replaced the first, with "Undo". Saving the spreadsheet no longer says a backup was made.

What is gone or moved:

- The five pictures on the first page, and the three tiles at the top of "Stats". The week and the streak are in
  "Consistency", the PRs under "Progress".
- "Plan" has no sections to hide. "Weekly Set Targets" is a page under "You", and hiding a section is under "Look" or
  "Edit Sections" at the foot of a tab. The demo data is under "Help", the app for your Home Screen too.
- On "Plan", days are moved with the buttons of "Schedule" and "Day Options", and an exercise is added with "+"; dragging a day, or an
  exercise from the library onto one, is gone. Exercises inside a day still drag.
- Names: "Complete Workout" was "Finish", "Freestyle" was "Blank Session", "Straight Sets" and "Top Set + Back-Offs" were
  "Same Every Set" and "Heavy, Then Lighter", "Training Max" was "Plan Max", "You" was "Your Training", "Look" was "Appearance",
  "Back Up to a File" was "Export Backup" and "Weekly Sets" was "Weekly Volume".
- "Train Anyway" on a rest day: "Start Now" on the next workout, or "Change", does its job.
- "Copy Last" on each exercise. "Same as Last Time" does it, in an exercise's menu for that one and in the "Workout" menu for
  every one, a tap more.
- "History" has no filter by exercise and no totals for each week: an exercise's workouts are on its own page. The "?" on
  "Today", "Plan", "Stats" and in a workout is gone; its text is in the Guide.
- A ready-made routine is used as soon as it is picked, with "Undo". A missed day says where its workout moved, not "missed".
- The sections of "Settings" can no longer be put in an order of your own: they are seven pages. "Today" and "Stats" still can,
  in "Edit Sections" and no longer by dragging on the page.
- A phone still on 2.98 is asked to update once your log has partials, two sides, a goal's day or a cleared injury, so it
  can't drop them.

Of the 55 things a lifter does most at the gym (tests/taps.js), five take one tap more than in 2.98: four on an exercise further
down that has nothing logged yet, which opens first, and "Same as Last Time" on one exercise. The rest take the same or fewer.

## 2.98

- **More kinds of plans.** Every exercise in "Plan" has a "Set Style": "Same Every Set", "Heavy, Then Lighter", "Pyramid", "5/3/1" or
  "Custom". Each shows your own sets and weights before you pick it, and "Undo" takes it back. Every set it fills in can be
  changed, and "+ Different Sets", "+ Week" and "+ Sets in Every Week" add your own: heavier or lighter sets, percentages of a
  "Plan Max", weeks that repeat, a lighter week. A plain exercise looks and works as it did, but for the four settings under "More".
- **"All-Out Last Set"**, under "More": 3 x 5 becomes 5, 5, 5+. Do 5, then as many more good reps as you can. A strong one brings a bigger
  jump: 225 for 5, 5, 10 goes to 240.
- In the workout each kind of set is one part of the exercise's card, with its own weight, and the next opens as you finish one.
  If your heavy set was too heavy today, the lighter ones come down with it, and the card says why.
- **5/3/1 and percentages keep count for you**: which week is next, and the "Plan Max", about 90% of your best. A round you made
  raises it, one short round asks it again, two take 10% off. Edit or delete an old workout and the week and the max follow.
- **Nothing is asked a fourth time.** Three workouts in a row that end the same, and the next one asks for something else: the next weight
  where every set reached the top, one rep more on one set where the reps stayed the same, about 10% less where you kept missing.
  Light dumbbells and stacks no longer stay on one weight for good.
- **Steps that fit the lift.** A leg press goes up 20 lb from 300 lb, not 5; a barbell 10 lb from 100 lb. Where that is too far for your
  reps, as on many 5s, the next smaller step is taken: 225 for 5 is followed by 230. A step you typed is used exactly, and the
  target, "+" and "-" now move by the same amount.
- Leaving early with every rep made keeps the weight once or twice; the third time in a row it moves you up.
- An exercise on two days keeps a weight for each day, unless both days ask the same sets and reps: a 5 x 5 day and a 1 x 5 day no longer
  move each other.
- Lighter sets by choice after your planned ones no longer bring the next weight down.
- After a step up that failed and then missed reps at the old weight, the old weight is asked again, not more.
- Back to 5s after weeks of 8s: the first workout is lighter, as after any break, and the next goes up from it. It said "Back after 6
  weeks" and asked for the same lighter weight every time.
- Change a plan from 5s to 6s and the weights you made for 5 are no longer called missed reps: 365 for 5s is followed by 350 for 6, not 330.
- "Hold the Weight", "Reps to Spare", "Load Step" and "Load Jump %" are under "More" in "Plan".
- Opening the app no longer slows down so much as your log grows: with five years of workouts it is about a fifth faster.
- On an account, the first time you use one of the new kinds of plan, your other phones and tabs ask to be updated. Until then
  they keep their own log and save nothing over it.
- The app's old way of saving an account is gone from its code; an account has been saved the new way since 2.96.

## 2.97.1

- A workout from your other phone counts at once. When one came in from another phone, or you signed in on a phone you had already
  set up, "Today", "Stats", your records and the next weights kept the old numbers until you reopened the app or saved
  something: "0/4 workouts this week" with two done, or 185 lb again after you had earned 195. Your log itself was
  complete. This came in with 2.96. Whatever way your log changes, every number is now read from it as it is.

## 2.97

- "Done" works the first time. If the app saved while its question was open, "Skip the Rest" and "Log" could say they
  were done and change nothing, so you had to answer again. The same went for "Remove Exercise", removing a cardio entry,
  and "Undo" after "Short on Time". Now the answer always lands on the workout you see.
- If another phone or tab changed that exercise while the question was open, the app says so and changes nothing, where
  it used to say it was done.
- The gray load and the gray reps of a set always belong together. After 205 x 5 and 175 x 10, the second set could show
  205 x 10, which you never did, and one tap saved it. Type another weight and the gray reps now show what you can expect
  at that weight.
- A 5 x 5 plan shows 5 on every set, at a new weight too. A plank or another hold on a deload or lighter day shows about two thirds of last
  time, as its sentence always said.
- With "Your Gym" set up, a suggestion's sentence no longer shows wrong numbers, like "below your 52-20 range" on a
  12-20 plan.
- In "History", "Asked" names the weight the app really asked for on that set.
- A target you beat is never asked again unchanged. When the app raised your last sets, the workout could say "Beaten" and
  the next one still ask the same. The card, the recap and the next target now give one answer, and the next target is
  never lower than one you just beat.
- When the app brings a load down because it was too heavy, and you do what it asks, the next target builds from there.
  It could ask the same light load again every time.
- Take a set off, and a target for every set no longer says it was beaten: it stays for next time, as a target for total
  reps always did.
- "Load Due" on "Today", and "due a step up" in "Coach" and on "Stats", show only when your target really goes up in
  weight. When more reps come first, they say "Next: more reps."
- "Next Session" on "Stats" is always the target "Today" shows, also on a deload, after a break and with "Ease Back In".
- The next weight is one your reps say you can lift for your plan. 65 lb x 5 on an overhead press stays at 65 until every
  set reaches 6, then goes to 70, not 75. Light dumbbells build a few reps first, never more than five past your range,
  and never ask for "15 lb for 1+ reps". Only ever do the reps shown? Each workout in a row at the top counts toward the next
  weight too, and the target says how many are left: 5 x 5 with the empty bar goes to 50 lb after three workouts of 5s.
- A weight that is too heavy comes down at once when no set reaches two thirds of the bottom of your range, or after three
  workouts under it with no progress, and never below a lighter one you've recently done in that range. One bad day right
  after a good one doesn't bring it down, and leaving after a set only a little short doesn't count as failing. Missing a weight and
  then taking the lighter sets the app offers does count, by a rep or by a lot: it could ask for the same weight every time.
- On 5 x 5 and other plans with one number of reps, missing reps three workouts in a row takes about 10% off, then you
  build back up. Before, the same weight could be asked for months.
- A lift that reads "No Gain" or "Down" on a rep range shows "Back Off" on its card: one tap takes about 10% off, and "Undo"
  takes it back. The workouts building back up don't count toward either word.
- "About 10% off" means the weight you have nearest it, on a lighter day, a deload, a first workout back and "Back Off"
  alike: 225 goes to 200, not 195. Where the next one down is too far, as from 20 lb dumbbells to 15, the weight stays, and
  the line says "same weight, half the sets". Before, a lighter day could halve a light lift.
- A cable or machine at its lightest is never asked for 0 lb. A lighter day, a deload, or a first set of one rep could do it.
- "Hold the Weight" keeps a lift at last time's weight until you say otherwise: in a workout under "Load Step", or in "Plan"
  under "Load". Nothing asks for more, the next sets don't move, and it's never called a weak spot. PRs still count.
- "Push Me to Progress", in "Settings" under "Your Training", does that for every lift at once when you turn it off. "Coach"
  then stops asking for more and "Today" stops asking about a deload.
- "Fill In Suggested Loads" is gone from "Settings". Every weight the app suggests shows in gray, and checking the set off logs
  it, so what you typed is never mixed up with what it suggested. A workout already open keeps its weights.
- "Focus Muscles" and "Priority Muscles" are one list, "Priority Muscles", in "Settings" under "Your Training". Your picks from
  both are kept. "Short on Time" keeps their sets longest, "Pick for Me" favors them, and "Coach" and "Stats" name them first.
  No weekly target changes: "Raise Weekly Targets" is its own tap, for up to two of them.
- One is said as one: "1 exercise" and "1 set" on "Today", in "Plan" and in "History". The fields of an open exercise in
  "Plan" line up.
- Uncheck a set and the rest it started stops with it. "Type Sets" starts the rest after the last set you type, as the
  checkmark does.
- When a first set was too heavy and the app brings the next ones down, the target says so ("Today: down to 180 lb"). It
  used to go on asking for the day's reps at the old weight.
- A stack that moves 5 lb is read from your log, so a light cable raise isn't held at the same weight for 25 reps.
- With no signal, "Sign Out" no longer says some changes haven't reached your account when they all have. With the app
  open in two tabs, it no longer misses a change made in the other one.
- A finished workout is sent to your account once, not again the next time you open the app.
- A PR comes from the weight and the reps alone. Reps in reserve never make one or hide one, on the PR message, the recap,
  "Records" and goals alike, so nothing depends on rating your sets.
- An estimated max is stated only from sets of 12 reps or fewer. A set of 15 says how strong you are at 15, not what you
  could do once, so a goal then says how close you are in percent alone. A new heaviest weight beats a higher estimate as
  the PR that's named first.
- Every lift has one word for how it's going, the same on every screen: "Up", "Down", "No gain", "No clear change", or
  "Too early to tell" until it has 6 workouts over 4 weeks. One good or bad day never makes it up or down, and "No gain" takes 8
  weeks. A lighter day, a deload and the way back from a break don't count against a lift.
- Weekly targets come from your own plan: a muscle is asked for the sets your plan gives it, never more. Added a ready-made
  plan and did every workout? "Coach" now says "On track: every muscle at target", where it could say your calves were 11
  sets short. A target you typed always wins, and "Raise Weekly Targets" still raises up to two muscles.
- On a rotation, a week is asked for the sets that many workouts really hold, so your streak no longer breaks on a week when
  the plan itself held fewer.
- With Reps in Reserve off, your saved sets no longer show the ratings you gave while it was on. They come back when you
  turn it on again.
- A set rated 4 in reserve counts as a hard set, and a set with no rating always does. "Count RIR 5 as Half a Set" is the
  setting for the ones past that.
- "Deload due" is now "A lighter week?", and it is a question, not a verdict. It comes when three main lifts or more are going down,
  or after 6 full weeks in a row while most lifts aren't going up, and never within 4 weeks of a break or a lighter week.
- "Stats" gives one thing to do, the same as "Coach". A muscle over its target is no longer listed as a problem unless it is
  past a maximum you typed, or 30 sets a week.
- Bodyweight's weekly rate needs weigh-ins from the last few weeks, and shows how sure it is.
- Weights imported from pounds stay in pounds you can load: 140, not 142.3. A weight you logged in the other unit is asked
  for as one your gym has: 270 lb, not 270.1, and a kettlebell you logged in pounds goes up by 4 kg, not 2.5.
- Pick a ready-made routine and it asks "When Do You Train?". Choose your weekdays and each workout keeps its day, however late
  you did last week's, or "No Set Days" and the next workout waits for you. Before, one late workout moved every week after it.
- "Erase Everything" and "Remove Photo" also clear the older copy some accounts still held from before 2.96. Before, it stayed
  in the account. "Undo" still brings your log back.
- A problem report and "Copy Diagnostics" never quote anything you typed. An error about a damaged entry could carry a few
  characters of it.
- A new lifter who starts in the middle of a week is no longer told that the first workout was "carried over" from Monday.
- Two machines that are really one can be joined: ✎ on the machine, then "Join with Another Machine". Their workouts count as
  one history, with one target and one set of bests. No workout changes, and "Separate" or "Undo" gives every number back.
- Type a machine's name a second time and the app asks: use that one, join them, or give this one a name of its own. It used
  to start a second machine with the same name and an empty history.
- "New Exercise" can't take the name of an exercise you already have.
- A sore joint holds back the lifts that load it, and no others. A flagged elbow no longer holds glute kickbacks or neck
  extensions, and a flagged knee now holds glute-ham raises. Rename one of the app's exercises and it's still read as what it is.
- "History" counts a week's sets the way "This Week" does, and calls them hard sets: a drop set is half a set. The two could
  say 48 and 42 for the same week. The Guide has a small table of what each kind of set counts toward.
- "Import Workouts" brings in weigh-ins too: a scale's list of dates and weights, a "Bodyweight" column beside your sets, or
  "bodyweight 182" in your notes. One a day, and never over one you already have. A line of notes with no sets under it is
  always listed as not understood; one right before another exercise used to be dropped without a word.
- A log you import later can join your routine. Workouts that match one of its days, by name or by their lifts, are added to
  that day, or kept as "Freestyle" if you'd rather. Before, they were always "Freestyle".

## 2.96

- One way of saving. A new account starts on it, and an older one is moved to it once, the first time it opens the app:
  every workout, weigh-in, routine, setting and the photo, checked one by one before the account is changed over. If
  anything can't be read or doesn't match, nothing is changed and the log stays on the phone.
- Something missing from the phone is no longer taken for something you deleted. A damaged file on the phone could
  delete weeks of workouts from the account and every other phone; now they come back from the account by themselves.
- With two accounts on one phone, deleted workouts no longer come back, and a new profile photo no longer goes to the
  other account.
- After a bad signal, saving goes back to trying quickly as soon as it has worked once.
- A profile photo you add or remove reaches your account at once, not with the next change. Added on a weak signal, it no
  longer makes "Sign Out" say that something isn't in your account.
- If the account is ever put back from a backup, every phone notices and they go on hearing each other.
- "Switch Back" and the list of devices with "Forget It" are gone from Settings: there is nothing left to switch.
- "Delete My Account" says that problem reports you sent are kept.
- Something deleted on the old version with no signal, just before updating, can come back once. Delete it again and it
  stays deleted.

## 2.95.9

- The rows of an exercise now add up to its target. The gray reps are still last time's, and still what the checkmark
  saves; "+1" beside one of them marks the set to get the extra rep on. It is saved only when you tap plus or type it.
- When the app raises your next sets, the target says so ("Today: 43+ reps over 4 sets, now 200 lb") and every rep
  counts toward it. Until now sets at the raised weight counted for nothing, and the recap could leave the lift out of
  "Targets beaten".
- "Keep 190 lb" now takes every set still to come back to 190. Until now, once you had done one set at the weight the app
  moved you to, the rest stayed there.
- When the app has raised your sets twice, rating the first set again no longer takes back the second raise, and Finish no
  longer asks whether a set the app raised was a warm-up; light first sets it used to miss are asked about.
- With **Fill In Suggested Loads** on, the rows follow a second raise, a weight brought back down, or a set
  you missed at a weight you typed, as they do in gray.
- The gray numbers in a workout are easier to read.

## 2.95.8

- One rule now says what kind of week it was, and every screen reads it, so two screens can't call one week two things.
- A deload you set for 2 days or more counts as one everywhere once one workout is done lighter in it. Until now, one
  begun late in a week could be followed on the Monday by "Deload due".
- A past week stays what it was. One lift that settled at a lighter level used to take "Lighter" off a whole week, two
  weeks later.
- With last week's workout still open, the streak waits for it instead of dropping to 0, and says which one it is, with
  a tap to open it.
- A streak of 0 says why ("Lower B was missed last week."), with a tap to mark that day as a rest day.
- "This Block vs Last" leaves out the same weeks as the weekly averages, and names each kind: lighter weeks, rest weeks
  and weeks with a break.
- The deload ask says what it counts: "9 weeks without a lighter one".

## 2.95.7

- "Type or Dictate Sets" never writes over a set. Each one goes in the next empty row, and when none is left a row is
  added; the message says how many. A set you skipped, one you typed and didn't check, and a drop set still to do all
  stay as they are. Reps typed alone work with every row done too, at the last set's weight.
- "Calibration Set" follows the same rule, and opens on the weight its row shows.
- On an assisted machine, "Calibration Set" asks for the help ("Assist") and saves it as help. Until now it saved it as
  weight added.
- For the project: a tracker row must name something that can be opened from this repository, and GitHub's tests are shared
  out by how long each takes, so the longest part should take about 26 minutes instead of 37. Every test still runs.

## 2.95.6

- What you type in a sheet is no longer lost to its ✕. The ✕, a tap outside, Back, Escape and "Update" all keep a sheet
  you have typed in and say "Save or cancel first"; "Cancel" is the one tap that lets it go. Every sheet you type in now
  has a "Cancel" ("Back" and "Not Now" became it). With nothing typed, the ✕ closes a sheet at once, as before.
- "Cancel" on a sheet opened over another goes back to the first as you left it: an import you pasted, an exercise you
  were editing.
- Minus and plus change the set to do next after "+ Drop" or "+ Set", not the one you had just done. The rest timer,
  "Type Sets" and a calibration set take the same one: the next below the last you did, and a set you skipped above it
  only when none is left below.
- All-Time Bests: each record names its own unit, lb or kg, and the heading says what the number is, in the workout
  screen's words (Total, Each, Added, Assist).
- For the project: before a push, the checks a change touches run on this computer; GitHub's full run in both browsers
  stays the gate.

## 2.95.5

- The preview has accounts of its own. Your Ironlog account isn't in it, so nothing tried there can reach a real log, and
  the preview can't be built with the live app's accounts. A report made there is copied as text for a message.

## 2.95.4

- The preview moved to its own address, https://vqx7.github.io/ironlog-preview/, so nothing in it can read the live app's
  sign-in or log. Its old address says where it went, and the old preview's offline copy is taken off the phone.
- On the preview, "Copy My Log from the App" is gone: export a backup in Ironlog and restore it there. Its sign-in asks
  for a test account, until 2.95.5.
- For the project: the live site is published by a run on `main`, once V approves it, and no longer from a branch anyone
  with write access could push to. The daily check compares the live site with `main`'s build file for file, and fails
  when a setting of that lock is changed. A merge that changes nothing on the site publishes nothing.

## Before it, nothing in the app

- The nightly backup is written for a private repository of V's, never this public one: its two secrets and its files are
  kept there, and it runs one exact version of the script, checked before it starts. It starts when he sets that up. The
  job here is removed. It had never held the secrets or kept a file.
- Code scanning's 40 alerts read: none a way in. Seven small faults in the project's own tools and tests fixed; the rest
  are false alarms, listed for V.
- The test project's three secrets reach only the steps that use them.
- The site is built in one job and published by another that installs nothing, so no outside package runs where a token
  can push to the live site.

## 2.95.3

- A "Counts With" variation is called by its own name everywhere in a workout and in Plan: the rest timer, the questions
  before a set or an exercise is removed, "Swap Exercise", "Short on Time", "Limited Equipment". With the original in
  the same workout, the recap and History give a record to the one that made it; 2.95.2 could name the other.
- "− Set" takes back a drop set or warm-up the app just added on one tap. It asks only when the set holds something you
  entered, and says "typed" only when you typed it. Finish asks about a drop set you added and never did, and mentions
  your next target only when a working set is left.
- A superset left with one exercise is no longer labelled a superset, whichever way the other left. Undo gives the pair
  back; after "Short on Time" it did not.
- The rest timer says what is next as the workout stands now, when an exercise is removed, moved or swapped while it
  runs.
- For the project: GitHub's four actions and three outside packages updated to their current releases; the update bot
  opens at most three pull requests at a time instead of ten.

## 2.95.2

- A message never covers what the app brings up: after "Done", the next exercise comes up below the message, so a thumb
  on its buttons can't hit Undo by mistake.
- The workout recap names each exercise as it was done: a "Counts With" variation's record and target under the same
  name.
- A long exercise name steps down one text size at most to keep its i beside it; past that the i sits on its own line.
- "Make a Variation" says why a name is refused: "An exercise already has that name. Pick another."
- For the project: the daily check waits on the backup's secrets instead of failing each morning; the tool that guards
  the tests reads about 210 checks it could not see; the update bot sends each major update alone.

## 2.95.1

- The account's database is backed up every night, encrypted, and restored into a throwaway database to prove the copy
  works (`scripts/backup.js`, `.github/workflows/backup.yml`; it starts once V adds its two secrets, OWNER.md).
- A daily operations check emails V when something is wrong: the live site not on the published build, no backup in two
  days, the database ping not run, the whole-project check overdue, or a release pull request left waiting; each run's
  page carries the week's scorecard (`scripts/operations.js`).
- GitHub's test runs in eight parts at once instead of four (its first full run took 56 minutes, against 70 to 77).
- A merge into main that holds exactly the files its pull request passed every test with is published without
  running every test a second time; anything else runs them all.
- Each release is tagged in git when it goes live, and listed here.
- The copyright line in Settings and in the repository.
- With a profile photo, the menu button's photo, dot and words sit in line on every screen; on a wide screen the photo
  sat at the top and the words at the bottom.
- Settings' privacy note and "Delete My Account" say that the database's backups are encrypted and kept for 30 days at
  most.
- A weekly update bot for the outside libraries and GitHub's actions.
- For V: the sync comparison (`docs/SYNC-CHOICE.md`) and his standing rules in the repository (`docs/STANDING.md`).

## 2.95

- One idea for what every lift is done on: a machine lift's ⋯ menu says "Machine", every other lift's says
  "Equipment", with the same sheet. Its pencil names the one in use and keeps its numbers; "Add Equipment" or "Add a
  Machine" starts a new one, said "First time on [name]". "New Machine or Gym" is gone.
- "Make a Variation": a copy of a lift under a new name, either "Separate" (its own history, targets and PRs, its first
  load a guess from the lift it came from) or "Counts With" the lift (the same history, targets, and PRs under the new
  name). In a workout, "Make and Swap In".
- A related lift's first load reads "A guess from [lift]: about ...".
- A lift's name keeps its i beside its last word.

## 2.94

- One message system: every message, shown under the top bar, declared once, in the glossary's words, never repeated on
  a refresh, a reopen or a sign-in. "Workout discarded" is one message.
- "Skip the Rest" first when sets are left; the other answer says what it logs.
- An average says its number and how many weeks it covers.
- A tap during or just after a scroll changes nothing.

## 2.93

- Each screen keeps its place; tapping the open tab goes to the top.
- A tick during or just after a scroll is ignored.
- "− Set" on an exercise's last set removes the exercise, with Undo; one Undo rule for every change.
- A workout's time runs from its first set to its last.
- Settings > More shows the version alone; the details are under Diagnostics.

## 2.92

- One tracker of what is open, every rule written down with the tests that hold it, and a check that fails a pull
  request removing or loosening a test without a written reason.
- Search engines read the site's noindex tag; AI crawlers are turned away.
