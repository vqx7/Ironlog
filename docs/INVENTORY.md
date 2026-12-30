# Inventory: what Ironlog has, and what happens to each

What a lifter meets in the app, read from the code (item 47, V 2026-12-13: "it should reflect the code and how parts fit
and what is used for what ... valid and kept up to date with every change"): every section of every tab, every sheet and
every stored setting, each with a recommendation to keep it, fix it or cut it, and where. The lists under **What the
code has** are written by `node scripts/inventory.js` and checked by `tests/hygiene.js`, so they cannot drift from the
code; the table under **Keep, fix or cut** is written by hand, and the same check fails a build where a feature has no
row or a row names something the code no longer has. A bare "ok" from V takes every recommendation. The modules
themselves are mapped in `ARCHITECTURE.md` (The module map), written the same way.

How the recommendations were made: the 172-item walkthrough's decisions (`claude/ironlog-v-notes-walkthrough.md` in the
project), the master plan's releases, and one question for each: does a lifter use it, and does it do what it says?
"Keep" means no change is planned; "Fix" names the release and the item; "Cut" names the release that takes it out and
why. A setting that is the app's own bookkeeping (a fold, an order, a version mark) is kept: a lifter never sees it, and
an older build reads it.

## Keep, fix or cut

| Feature | Verdict | Why, and where |
|---|---|---|
| `dash:body` | Keep | Weigh-ins, waist and the bodyweight trend; the one place weigh-ins are charted |
| `dash:consistency` | Fix | Its averages lose "the N weeks you trained of the last 4" in 2.94 (item 170 b); progress per lift by what changed comes with Stats in 3.3 |
| `dash:exercise` | Keep | Strength: wins, lifts moving up and weak spots by muscle, built on V's Stats direction of 2026-12-13 (2.90); the chart pass is 3.3 |
| `dash:records` | Fix | Each PR shown with its own number beside it (item 75), 3.3 |
| `dash:toward` | Keep | Goals and the PRs a rep or two away |
| `dash:volume` | Fix | Muscles: the weeks phrase goes in 2.94 (170 b); a test per chart and range in 3.3 (item 88) |
| `lift:gear` | Keep | A lift's page, **Weight and Equipment**: what it is done on, its load step and the weight it is held at, with **Change**. New in 3.0 |
| `lift:goal` | Keep | A lift's page, **Goal**: where it stands, and the way to set or change it. New in 3.0 |
| `lift:how` | Keep | A lift's page, **Muscles and How-To**: its muscles, its videos and its own settings. New in 3.0 |
| `lift:records` | Keep | A lift's page, **Records**: its bests, its PRs and the rewards it has earned. New in 3.0 |
| `lift:workouts` | Keep | A lift's page, **Every Workout**: each workout that did it with its sets, a missed one marked, a tap to the workout. It takes the place of the lift's history sheet. New in 3.0 |
| `muscle:lifts` | Keep | A muscle's page, **Its Lifts**: the lifts that train it, each a tap from its own page. New in 3.0 |
| `settings:data` | Keep | Backups, import, export; on the preview, a backup from the live app restores here (2.95.4) |
| `settings:gym` | Fix | Your Gym: a test that each setting changes what it says it changes, and any that changes nothing cut (items 65, 76), 3.4 |
| `settings:help` | Keep | Report a Problem, Ask a Question, Suggest Something, the Guide |
| `settings:look` | Keep | **Look**: dark or light, style, accent color and every tab's sections. Main Event, once planned as a second style (item 122), is dropped (V, 2026-12-29) |
| `settings:more` | Fix | The version alone; the rows check and the error log behind **Diagnostics**, still copyable for a report (item 4), 2.93 |
| `settings:targets` | Keep | **Weekly Set Targets** per muscle, opened from **You**; each setting's effect proven in 3.4 (item 65) |
| `settings:workout` | Keep | **Workout**: the rest timer, what a tick does, effort and what is shown; Rest Timer and Logging and Reps in Reserve were two groups before 3.0 |
| `settings:you` | Keep | **You**: goal, experience, days a week, priority muscles and bodyweight; Your Training before 3.0. Each proven to change something or cut is `setting:profile`'s row |
| `program:library` | Keep | Plan's **Exercise Library**, folded: the search and the list, each lift held and dragged into a day or added with **+**. 2.98's Add Exercises, back in 3.1 (V, 2026-12-29) |
| `today:body` | Keep | Hidden by default; weigh-ins any day (item 19) |
| `today:coach` | Keep | Hidden by default; Stats carries the coach's one change (decision 10: keep it off) |
| `today:injuries` | Keep | An injury's ask and its areas (item 48 tests in 2.97); one line until it is opened or asks, 3.1 |
| `today:map` | Keep | The muscle map, Flat and 3D; the female body in 4.0 (item 62) |
| `today:moving` | Keep | Lifts Moving: per-lift lines, a tap to the lift on Stats |
| `today:session` | Keep | **Workout Preview**: today's lifts with their sets and weights, open unless folded; folds again since 3.1 |
| `today:tiles` | Keep | At a Glance, hidden by default |
| `today:week` | Fix | The week bar keeps its place across tabs and Back with the rest of the page (item 53), 2.93 |
| `sheet:account` | Fix | The screens that send a sign-in code or reset link say how long it lasts (item 90), 2.94 |
| `sheet:addDay` | Keep | **Add a Workout Day**: its weekday, its name and what it starts from. New in 3.0 |
| `sheet:bests` | Keep | Stats' **All-Time Bests**. New in 3.0 |
| `sheet:blockLen` | Keep | Stats' **Block Length**, to pick. New in 3.0 |
| `sheet:bmenu` | Fix | The exercise's ⋯ menu: **New Machine or Gym** becomes the one equipment choice, and **Make a Variation** is added (items 171, 147), 2.95 |
| `sheet:brk` | Keep | Take a Break: deload, rest, injury, one button (V, 2026-12-06) |
| `sheet:bw` | Keep | Bodyweight entry, never required |
| `sheet:cal` | Keep | The calibration set (RIR check), shown only with RIR on |
| `sheet:calendar` | Keep | The month calendar from History, Consistency and the week bar |
| `sheet:cardio` | Fix | Log Cardio by activity with 4.0 (item 133) |
| `sheet:checkin` | Keep | The optional check-in (sleep, energy, aches) before a workout |
| `sheet:confirm` | Keep | One confirm sheet for every ask; its words in the message registry, 2.94 |
| `sheet:day` | Keep | A date, from the week bar, This Week or the calendar: what was done on it and what is due on it, each of a day's two workouts with its own button. New in 3.0 |
| `sheet:dayFrom` | Keep | What a new day starts from: a ready-made routine's day, or one of the lifter's own. New in 3.0 |
| `sheet:dayOpts` | Keep | **Day Options**: a workout day renamed, moved, copied, given a second workout, reordered, set aside or taken out. New in 3.0 |
| `sheet:dayOrder` | Keep | A day's exercises in their order, each a place up or down. New in 3.0 |
| `sheet:dayPlace` | Keep | Where a day goes when it is moved or copied, with what becomes of the one there. New in 3.0 |
| `sheet:eq` | Keep | Limited Equipment |
| `sheet:equip` | Keep | **Weight and Equipment** of a lift: what it is done on, lb or kg, its load step and heaviest load, Hold the Weight and a plan's training max, one sheet where there were three (V, 2026-12-27). New in 3.0 |
| `sheet:exEdit` | Fix | The exercise editor gains **Make a Variation**: counts with the original or separate (item 147), 2.95 |
| `sheet:exMus` | Keep | Muscles Worked, from a lift's muscle line |
| `sheet:fbInbox` | Keep | V's inbox of reports; the owner console replaces it in 4.5 (item 149) |
| `sheet:feedback` | Fix | Reports from the preview marked as the preview's (item 23), 2.95 |
| `sheet:finish` | Keep | **Complete Workout**: the workout as it will be saved, shown where something is left to settle (items 10, 159). New in 3.0 |
| `sheet:goal` | Keep | A lift's goal |
| `sheet:guide` | Fix | Rewritten short once the rules settle, the sources kept (item 110), 3.5 |
| `sheet:icon` | Keep | The one-time note on an iPhone that the icon changed |
| `sheet:imp` | Fix | Imports followed through every screen; a later import joins the routine's days; weigh-ins importable (items 8, 60), 2.97 |
| `sheet:injback` | Keep | Back from an injury: **Ease Back In** or **Pick Up Where I Left Off** |
| `sheet:install` | Keep | Get the app on the phone |
| `sheet:libOne` | Keep | A lift of the library: what it trains and is done on, the way to add it, and all that can be read, changed or hidden of it. New in 3.0 |
| `sheet:liftNotes` | Keep | A lift's notes: how it is set up, kept with its machine, and what its workouts said. New in 3.0 |
| `sheet:liftWhat` | Keep | What a lift's chart shows, to pick. New in 3.0 |
| `sheet:machine` | Fix | One equipment idea for every lift whose equipment can differ, not machines alone (item 171), 2.95 |
| `sheet:menu` | Keep | The top-right menu: profile photo, Guide, Report a Problem, Your Data |
| `sheet:note` | Fix | Its brackets ("(kept for next time)", "(Optional)") go in 2.94; a clear note icon with a dot in 3.1 (items 96, 139) |
| `sheet:past` | Fix | A quick past workout with several lifts on first run (item 60), 3.2 |
| `sheet:photo` | Keep | The profile photo, large, with Change and Remove |
| `sheet:pic` | Keep | A note's picture, large |
| `sheet:pickEx` | Keep | Pick for Me inside a workout |
| `sheet:pickToday` | Keep | Pick for Me from Change |
| `sheet:picker` | Keep | The exercise picker |
| `sheet:planMax` | Keep | A lift's plan max and its step, for sets that are a percent of it, 2.98 |
| `sheet:planSets` | Keep | **Weekly Sets**: what the routine plans of each muscle against its target; Plan's Weekly Volume before 3.0 |
| `sheet:quick` | Keep | Type or Dictate Sets |
| `sheet:recap` | Keep | The recap after **Complete Workout**; the sheet before saving is `sheet:finish` since 3.0 |
| `sheet:rename` | Keep | A name to change: a routine's, a day's, or that of a day's second workout. New in 3.0 |
| `sheet:restDay` | Keep | A rest day: the workout set aside there, if any, and the way to put one on it. New in 3.0 |
| `sheet:routine` | Keep | A routine of the lifter's: what can be done with the one Plan shows, and the way to use another or see its days. New in 3.0 |
| `sheet:routineNew` | Keep | A new routine |
| `sheet:sched` | Keep | **Schedule**: the workouts on set weekdays or in order (item 49). New in 3.0 |
| `sheet:sets` | Keep | **Sets, Reps, and Rest** of a workout's lift: its plan, the workout open following it. New in 3.0 |
| `sheet:setStyle` | Keep | Set Style: a lift's sets filled in as one kind, or built by hand, 2.98 |
| `sheet:short` | Keep | Short on Time |
| `sheet:startAlt` | Keep | Change: another way to train today, **Skip It** among them |
| `sheet:whenTrain` | Keep | When a ready-made routine is trained: its weekdays, or no set days (2.97, NEW-419) |
| `sheet:templates` | Fix | Ready-made routines checked against established sources, and routines for the new methods (items 112, 114), 3.0 |
| `sheet:text` | Keep | A text to read or copy (a backup's text, diagnostics) |
| `sheet:trash` | Keep | **Recently Deleted**: 30 days, restore or delete for good (item 82, no change); a section of History before 3.0 |
| `sheet:variation` | Keep | Make a Variation: a name, **Counts with** or **Separate** (item 147), new in 2.95 |
| `sheet:weekSets` | Keep | Stats' **Week by Week**: the sets each muscle got in each of the last weeks. New in 3.0 |
| `sheet:wkmenu` | Keep | The workout's menu: date, Check-In, Short on Time, Bodyweight, Save for Later, Discard |
| `setting:accent` | Keep | The accent color |
| `setting:askedShow` | Keep | History lists what the app asked of each set, off unless turned on |
| `setting:autoAdj` | Keep | The sets after one clearly off plan adjust by themselves, on by default (item 165); rows it adjusted are marked quietly since 3.0 (item 74) |
| `setting:autoDone` | Keep | Auto-mark: **Next** on grey reps logs them |
| `setting:bands` | Keep | The weekly set targets |
| `setting:barKg` | Keep | The bar's weight |
| `setting:barU` | Keep | The unit the bar's weight was typed in |
| `setting:blockWeeks` | Keep | This Block vs Last's length |
| `setting:bwEvery` | Keep | How often a weigh-in is offered (item 19: the cadence is fine) |
| `setting:bwGoalPct` | Keep | The bodyweight goal's rate a week |
| `setting:bwUnit` | Keep | Bodyweight's unit |
| `setting:calSnooze` | Keep | Bookkeeping: when the calibration nudge may come back |
| `setting:dashFolded` | Cut | Nothing reads it; kept so builds several apart read the same settings (old row 382). Taken out with the old saving method, 2.96 |
| `setting:fillFrom` | Keep | **Mark All Done Fills In**: what the app suggests, or the lifter's last set done. New in 3.0 |
| `setting:folds` | Keep | Bookkeeping: which sections are open. A tab's own sections are kept on the phone alone since 3.1 (`folds.ts`) |
| `setting:gym` | Keep | Your Gym's plates, bars, dumbbells and machines; each proven in 3.4 |
| `setting:heightCm` | Keep | Height, for waist to height |
| `setting:hidden` | Keep | Bookkeeping: sections hidden |
| `setting:homeFolded` | Cut | Nothing reads it (old row 382). Taken out in 2.96 |
| `setting:lay` | Keep | Bookkeeping: the order and the hidden sections were laid out by the lifter, on 3.1 or later, so they are taken as they stand |
| `setting:lastExport` | Keep | Bookkeeping: the last backup, for the backup nudge (item 154) |
| `setting:loadFill` | Cut | **Fill In Suggested Loads** blurred the app's suggestion with what was typed and caused two bugs (REV43 F1, F2); a tap on the checkmark logs the load in gray (item 87). Gone in 2.97: nothing reads it, and a log that has it keeps it for the builds before, which do |
| `setting:onboarded` | Keep | Bookkeeping: first run finished |
| `setting:ownTargets` | Keep | The lifter set their own weekly targets, so the app does not refit them |
| `setting:priorities` | Keep | Priority Muscles, one list with the profile's focus since 2.97 (`priorityIn`) |
| `setting:profile` | Fix | Your Training's goal, experience and days: each proven to change something or cut (items 65, 76), 3.4; its focus is the priority muscles whose weekly target is raised |
| `setting:push` | Keep | Push Me to Progress, on unless turned off: every lift held at its weight (item 148), new in 2.97 |
| `setting:removedLib` | Keep | Library lifts the lifter hid |
| `setting:rirAsk` | Keep | Ask the effort after each set, with RIR on |
| `setting:rirHalf` | Keep | Effort in half steps |
| `setting:rirMode` | Keep | Reps in Reserve, off for a new install (V, 2026-12-02) |
| `setting:rirScale` | Fix | RIR or RPE; its label loses the brackets in 2.94 (item 96) |
| `setting:secOrder` | Keep | Bookkeeping: section order |
| `setting:smallPlates` | Keep | The small plates the gym has |
| `setting:style` | Keep | Standard or Sunset Coast; Main Event is dropped (V, 2026-12-29) |
| `setting:theme` | Keep | Light, dark or the phone's |
| `setting:tidyV` | Cut | Nothing reads it (old row 382). Taken out in 2.96 |
| `setting:timeBudget` | Keep | Short on Time's minutes |
| `setting:timerCompact` | Keep | The compact rest timer |
| `setting:timerMode` | Keep | The rest timer on its own, by hand or off |
| `setting:timerSound` | Keep | The rest timer's sound |
| `setting:todayStart` | Keep | Whether Today starts the plan's workout or a blank one |
| `setting:unit` | Keep | The app's unit, lb or kg |
| `setting:userName` | Keep | The name in the greeting |
| `setting:wakeLock` | Keep | The screen kept on in a workout |
| `setting:weekFrom` | Keep | The day the week starts (V, 2026-12-08) |

## What the code has

<!-- generated by scripts/inventory.js: do not edit by hand -->

29 sections, 62 sheets and 46 settings.

### Sections, by tab

| Id | Title | Drawn in |
|---|---|---|
| `dash:body` | Body | `statsbody.ts` |
| `dash:consistency` | Consistency | `statsweeks.ts` |
| `dash:exercise` | Strength | `stats.ts` |
| `dash:records` | Records | `statsrecords.ts` |
| `dash:toward` | Work Toward | `stats.ts` |
| `dash:volume` | Muscles | `statsmuscles.ts` |
| `lift:gear` | Weight and Equipment | `liftpage.ts` |
| `lift:goal` | Goal | `liftpage.ts` |
| `lift:how` | Muscles and How-To | `liftpage.ts` |
| `lift:records` | Records | `liftpage.ts` |
| `lift:workouts` | Every Workout | `liftpage.ts` |
| `muscle:lifts` | Your Lifts | `musclepage.ts` |
| `program:library` | Exercise Library | `plan.ts` |
| `settings:data` | Your Data | `settings.ts` |
| `settings:gym` | Your Gym | `settings.ts` |
| `settings:help` | Help | `settings.ts` |
| `settings:look` | Look | `settings.ts` |
| `settings:more` | More | `settings.ts` |
| `settings:targets` | Weekly Set Targets | `settings.ts` |
| `settings:workout` | Workout | `settings.ts` |
| `settings:you` | You | `settings.ts` |
| `today:body` | Body | `body.ts` |
| `today:coach` | Coach | `today.ts` |
| `today:injuries` | Injuries | `today.ts` |
| `today:map` | Muscle Map | `map.ts` |
| `today:moving` | Lifts Moving Up | `today.ts` |
| `today:session` | Workout Preview | `todaycard.ts` |
| `today:tiles` | At a Glance | `today.ts` |
| `today:week` | (set as it is drawn) | `week.ts` |

### Sheets

`sheet:account`, `sheet:addDay`, `sheet:bests`, `sheet:blockLen`, `sheet:bmenu`, `sheet:brk`, `sheet:bw`, `sheet:cal`, `sheet:calendar`, `sheet:cardio`, `sheet:checkin`, `sheet:confirm`, `sheet:day`, `sheet:dayFrom`, `sheet:dayOpts`, `sheet:dayOrder`, `sheet:dayPlace`, `sheet:eq`, `sheet:equip`, `sheet:exEdit`, `sheet:exMus`, `sheet:fbInbox`, `sheet:feedback`, `sheet:finish`, `sheet:goal`, `sheet:guide`, `sheet:icon`, `sheet:imp`, `sheet:injback`, `sheet:install`, `sheet:libOne`, `sheet:liftNotes`, `sheet:liftWhat`, `sheet:machine`, `sheet:menu`, `sheet:note`, `sheet:past`, `sheet:photo`, `sheet:pic`, `sheet:pickEx`, `sheet:pickToday`, `sheet:picker`, `sheet:planMax`, `sheet:planSets`, `sheet:quick`, `sheet:recap`, `sheet:rename`, `sheet:restDay`, `sheet:routine`, `sheet:routineNew`, `sheet:sched`, `sheet:setStyle`, `sheet:sets`, `sheet:short`, `sheet:startAlt`, `sheet:templates`, `sheet:text`, `sheet:trash`, `sheet:variation`, `sheet:weekSets`, `sheet:whenTrain`, `sheet:wkmenu`

### Settings

| Id | What it is (its comment in types.ts) |
|---|---|
| `setting:accent` |  |
| `setting:askedShow` | History lists what the app asked of each set under what was done (391): absent, off, unless turned on. |
| `setting:autoAdj` |  |
| `setting:autoDone` |  |
| `setting:bands` |  |
| `setting:barKg` |  |
| `setting:barU` | The unit the bar's weight was entered in, absent with it. |
| `setting:blockWeeks` | Weeks a block runs on Stats' This block vs last: 'auto' ends one at a lighter, rest or missed week; absent is BLOCK_WEEKS_DEFAULT. |
| `setting:bwEvery` |  |
| `setting:bwGoalPct` |  |
| `setting:bwUnit` |  |
| `setting:calSnooze` |  |
| `setting:dashFolded` |  |
| `setting:fillFrom` | "Mark All Done Fills In": 'mine', the sets left show the last set done, its load and reps, in gray ("My Last Set"); absent, what the app suggests. |
| `setting:folds` |  |
| `setting:gym` |  |
| `setting:heightCm` |  |
| `setting:hidden` |  |
| `setting:homeFolded` |  |
| `setting:lastExport` |  |
| `setting:lay` | The layout (secOrder, hidden) is the lifter's own as it stands, set the first time they lay out anything in 3.1 or later; absent, what older builds put there unasked is looked past (layout.ts layoutOf). |
| `setting:loadFill` | Fill In Suggested Loads, a switch now gone: nothing reads it, and a log that has it keeps it for the older builds that do. |
| `setting:onboarded` |  |
| `setting:ownTargets` |  |
| `setting:priorities` |  |
| `setting:profile` |  |
| `setting:push` | Push Me to Progress turned off: every lift is held (model.ts holdsIn), and the coach asks for nothing. |
| `setting:removedLib` |  |
| `setting:rirAsk` |  |
| `setting:rirHalf` |  |
| `setting:rirMode` |  |
| `setting:rirScale` |  |
| `setting:secOrder` |  |
| `setting:smallPlates` |  |
| `setting:style` | A whole palette in place of Standard's (V, 2026-11-21): absent is Standard, so logs without one read as before. |
| `setting:theme` |  |
| `setting:tidyV` |  |
| `setting:timeBudget` |  |
| `setting:timerCompact` |  |
| `setting:timerMode` |  |
| `setting:timerSound` |  |
| `setting:todayStart` |  |
| `setting:unit` |  |
| `setting:userName` |  |
| `setting:wakeLock` |  |
| `setting:weekFrom` | The weekday the lifter's week starts on, 1 Tuesday to 6 Sunday; absent is Monday (model.ts weekFromIn). |

<!-- end of the generated part -->
