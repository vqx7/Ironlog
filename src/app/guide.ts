/* The Guide: it must say what the code does, so its words change with the
   rules they state. */

import { andList, numWord, pctOf, shareWords, timesWord, upFirst, MINUTE_S, WEEK_DAYS } from './util';
import {
  BACK_DAYS,
  BACK_RIR,
  BEST_WEEKS,
  LONG_BREAK_DAYS,
  BRZYCKI_TOP,
  CLEARLY_EASY,
  CLEARLY_OFF,
  DRIFT_N,
  DELOAD_GAP_DAYS,
  DROP_START,
  E1_MAX_REPS,
  FATIGUE_RIR,
  HALF_SET,
  HARD_RIR,
  HELPER_CREDIT,
  LIGHTER_LOAD,
  LIGHTER_READING,
  LIGHTER_REF,
  LIGHTER_SET_SHARE,
  LIGHT_SHARE,
  NEW_LEVEL,
  PACE_DAYS,
  PACE_MIN,
  PACE_N,
  REACH_REPS,
  RECENT_WEEKS,
  REP_PR_SHARE,
  RIR_CALL_TOP,
  SESSION_CAP,
  SHORT_MIN_SETS,
  USUAL_BEFORE,
  WORK_FLOOR
} from './formulas';
import { FREE_JUMP, STEPS } from './units';
import type { StepKind } from './types';
import { BWF, MK, ML, TARGETED, TRACK_ONLY, USUAL_RANGE } from './library';
import { CAL_WEEKS, RIR_USUAL_MIN } from './setread';
import { DEFAULT_PLAN, PROFILE_PLAN } from './routines';
import { FOCUS_MAX, FOCUS_UP, MAINT_SHARE, STR_NEAR, STR_REST } from './profile';
import { BLOCK_WEEKS_DEFAULT, BW_EVERY_DEFAULT } from './layout';
import { TRASH_DAYS, TRASH_MAX } from './records';
import { IMPORT_REPEATS, IMPORT_WEEKS } from './importing';
import { LIGHT_RIR, NIL, awayWords, effAt } from './format';
import { HELPER_LIFTS, PICK_DAYS } from './logindex';
import { LIGHTER_ASK, MISSED_WEEKS_SAID, SETS_ADDED } from './coach';
import { AVG_WEEKS, FIRST_WEEK_REASON, FULL_WEEK, LIGHTER_WEEK_WORDS } from './weeks';
import { BODY, LINE, ODD, REAL_PCT } from './trend';
import { IN_USE_DAYS, KIN } from './engine';
import { BACK_OFF, FAILED_DAYS, HELD_RUN, MOST_UP, PAST, STUCK_RUN, TIRED } from './nextload';
import { MAX_START } from './lines';
import { DISPLAY_VERSION } from './config';
import { NEWS } from './news';
import { state } from './store';
import { appU } from './live';
import { UNDO_DAYS } from './storage';
import { AUTH, FB } from './providers';
import { halfLbl } from './effort';
import { FAR_ABOVE } from './targets';
import { whtrBands } from './statsbody';
import { CAL_OFFER } from './worksets';
import { html } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { markup } from './view';
import { ODD_ADDED_BEST, ODD_ADDED_BW, ODD_BEST, ODD_REPS, ODD_REPS_TIMES, ODD_SESSION } from './oddloads';
import { USUAL_SHARE } from './usual';
import { SET_COUNTS } from './setkinds';

/* The muscles the Guide names, read from the tables that decide them, not typed in, so a muscle added to a table is
   never missing here. Those with a target in their table's order;
   the others in the muscles' order, the ones never a focus last. */
const musSaid = (m: string): string => String(ML[m]).toLowerCase();
const TARGETED_SAID = andList([...TARGETED].map(musSaid));
/** The muscles Your Training can't raise. */
const NEVER_SAID = andList([...TRACK_ONLY].map(musSaid));
const TRACKED_SAID = andList([...MK.filter(m => !TARGETED.has(m) && !TRACK_ONLY.has(m)), ...TRACK_ONLY].map(musSaid));

/* The Guide's numbers, each the constant its rule applies (the numbers pass), so a changed rule changes what the Guide says. The profile's plans
   are Strength's, Both's and a first year's. */
const S = PROFILE_PLAN.strength,
  B = PROFILE_PLAN.both,
  F = PROFILE_PLAN.first;
/** A load step in the unit on screen. */
const stepWords = (st: Readonly<Record<'kg' | 'lb', number>>, kg: boolean): string =>
  kg ? `${st.kg} kg` : `${st.lb} lb`;
/** How a lift can be loaded, by the name a lifter knows it by, as its load step reads it (units.ts STEPS). */
const STEP_ROWS: readonly (readonly [string, StepKind])[] = [
  ['Leg machines loaded with plates', 'legs'],
  ['Barbell, Smith machine, and other machines loaded with plates', 'plates'],
  ['Machine stack, cable, or assisted machine', 'stack'],
  ['Dumbbells, each', 'each'],
  ['Kettlebells', 'bell'],
  ['Weight added to a bodyweight lift, and other small loads', 'added']
];
/** Its steps in words: "5 lb; 10 from 100 lb; 20 from 300 lb". */
const stepTable = (k: StepKind, kg: boolean): string => {
  const u = kg ? 'kg' : 'lb';
  return STEPS[k][u]
    .map(([from, step]) => (from ? `${step} from ${from.toLocaleString()} ${u}` : `${step} ${u}`))
    .join('; ');
};
/** The weeks the radar can average besides its default. */

/** What each kind of set counts toward, as setkinds.ts has it: the rows by their names here. */
const SET_ROWS: readonly (readonly [string, keyof typeof SET_COUNTS])[] = [
  ['Working', 'work'],
  ['Drop', 'drop'],
  ['Missed', 'missed'],
  ['Partials Alone', 'partials'],
  ['Warm-up', 'warm']
];
const setTable = (): string => {
  const yes = (v: boolean): string => `<td>${v ? 'Yes' : NIL}</td>`;
  return `<table class="t u-mb10"><tr><th>Set</th><th>Weekly sets</th><th>Weight lifted</th><th>PRs, trend</th><th>Next target</th></tr>${SET_ROWS.map(
    ([name, k]) => {
      const c = SET_COUNTS[k];
      return `<tr><td>${name}</td><td>${c.sets === 1 ? '1' : c.sets ? upFirst(shareWords(c.sets)) : NIL}</td>${yes(c.weight)}${yes(c.best)}${yes(c.target)}</tr>`;
    }
  ).join('')}</table>`;
};

/* The Guide: how Ironlog works and the rules behind its numbers, in
   one place, opened from the menu. Screens keep the number and the action;
   the reasoning lives here, so it is findable on a phone where nothing can
   be hovered. Each topic folds. Keep it in step with the code: the rules
   here are the ones suggest(), IDX() and shortPlan() apply. */
export function guideSheet(m: { open?: string | undefined }): TemplateResult {
  const off = state.settings.rirMode === 'off';
  const kg = appU() === 'kg';
  const accts = !!AUTH();
  const where = accts
    ? `<p><b>Without an Account</b> your log is on this phone only: deleting the app deletes it. Export a backup in <b>Settings</b>, <b>Your Data</b>, and keep it in Files.</p>
   <p><b>With an Account</b> it is saved there too, and signing in on any device brings it back, with your profile photo if you add one. Only you and the app owner can see them. Your email is used only to sign in and reset your password; nothing is shared or sold. <b>Continue Without an Account</b> on the first page keeps everything on the phone, and the account can be added any time from the menu.</p>`
    : `<p><b>Your Log</b> is saved in this browser only: clearing its data deletes it. Export a backup in <b>Settings</b>, <b>Your Data</b>.</p>`;
  const report = FB()
    ? '<p><b>Report a Problem</b> is in the menu at the top right and in <b>Settings</b>, <b>Help</b>. It needs an account, and never includes your workouts.</p>'
    : '<p><b>Report a Problem</b> is in the menu at the top right and in <b>Settings</b>, <b>Help</b>. Here it copies the details for a message instead of sending them, and never includes your workouts.</p>';
  const T = [
    [
      'today',
      'Today',
      `<p><b>The Card at the Top</b> is the next day of your routine. Start begins it; <b>Change</b> has everything else: short on time, <b>Limited Equipment</b>, <b>Pick for Me</b>, a blank session, <b>Skip It</b>, <b>Log Cardio</b>, and another day of your plan; <b>Take a Break</b> has a deload, rest days, and an injury. With <b>Settings</b>, <b>Rest Timer and Logging</b>, <b>Today Starts With</b> a blank session, the card starts an empty session instead, the plan's day in Change; your week is then measured by sessions and hard sets, not a plan.</p>
   <p><b>Fixed Weekdays</b>: a workout done on another day counts for its own day, so the week adapts to a day that slipped. The card offers the earliest workout this week still to do, carried over, with <b>Skip It</b> to let it go and today's own a tap away; once today's is done, the next one this week. A workout skipped is not owed that week: not missed, and the week asks one less. A day can hold a second workout (<b>Plan</b>, <b>Add a Second Workout</b>), and the card offers it once the first is done.</p>
   <p><b>Take a Break</b>: <b>Deload</b> is ${shareWords(LIGHTER_SET_SHARE)} the sets (rounded up), about ${pctOf(LIGHT_SHARE)}% of the loads, ${LIGHT_RIR} or more reps in reserve, and nothing to beat; <b>Rest</b> is days off; <b>Injury</b> holds one area. Pick the days on the calendar, from any day (a past one too) for a day, a week, two, or to a day you tap; it ends by itself. A rest day plans nothing and is never missed: the week asks that much less, a cycle waits, and the streak skips a week of rest. A session on a deload day is a deload, even one marked after it was saved. A lift you still do at its usual load and reps, for as many sets, counts in full for that lift: its next target and its trend; a lift done lighter, or for fewer reps or sets, does not. A PR counts on any day. After ${LIGHTER_ASK.weeks} full weeks in a row the card may offer a lighter week: the rules are under <b>Volume and Stats</b>.</p>
   <p><b>Short on Time</b>: give your minutes. Sets come off down to ${SHORT_MIN_SETS} per exercise, then exercises not started drop out. Priority muscles, weak spots, exercises you have started, and at least one exercise per muscle are kept longest. Done sets are never touched. Trimmed work does not count against trends. Undo puts it back.</p>
   <p><b>Minutes</b> (~75 min) are worked out from your sets, reps, and rest. Once you have finished ${PACE_MIN} sessions in the app in the last ${PACE_DAYS / WEEK_DAYS} weeks, they follow how long yours take against that estimate: the typical one of your newest ${PACE_N}, so one long day does not move it, and a clock left running is left out.</p>
   <p><b>Pick for Me</b> ranks your routine's days by what each muscle got in the last ${PICK_DAYS} days against your targets, or the usual range where it has none, how recently it was trained hard, injuries, and your cycle. Starting one moves your cycle on from there.</p>
   <p><b>Blank Session</b>: any exercises, not tied to a routine day, so your cycle stays put.</p>
   <p><b>Two Sessions in a Day</b> are kept in the order you started them, and a calendar day with two asks which to open. A lift done again the same day in the same rep range asks what it did earlier that day, with no step up; in another range, that range's rules apply. The next day's target comes from the better of the two.</p>
   <p><b>Weigh-In</b>: a card asks for your bodyweight every ${BW_EVERY_DEFAULT / WEEK_DAYS} weeks once you have weighed in or log bodyweight lifts (<b>Settings</b>, <b>Measurements</b>, <b>Weigh-In Reminder</b>: every week, 2 weeks, month, or off). Pull-ups, dips, and push-ups are read at your latest weigh-in.</p>
   <p><b>This Week</b> counts hard sets logged against hard sets planned; <b>Month</b> shows the calendar instead, and the title becomes <b>This Month</b>. The bar at the top of every tab is this week: filled is a day you lifted, a coloured outline is cardio only, a grey ring is a workout planned ahead, and with fixed weekdays a red ring is one missed and a plain day one done on another day. Tap an empty past day to log a workout for it. The calendar shows the workouts planned ahead the same way, for a year: tap one to see it on Today; a numbered cycle is counted on from where you are, one day at a time, and rest days planned ahead plan nothing and hold the cycle where it is. A rest day or a workout skipped reads as rest on the bar.</p>`
    ],
    [
      'log',
      'Logging a Session',
      `<p><b>Grey numbers are suggestions.</b> Tick a set to log the numbers it shows, or type over the load or reps first. Nothing you type is ever changed by the app.</p>
   <p><b>Grey Reps</b>: what you did on that set last time, at today's weight. One set under the range among the others shows the bottom of the range. At another weight, last time's reps no longer fit: it shows the set above's reps at that weight, or what your estimate says you can do with it. A plan of one number (5 x 5) shows that number. Lighter day or deload: the bottom of the range; a hold, about two thirds of last time. The checkmark saves these numbers. Where they come to one rep short of the target, <b>+1</b> marks the set to add it on, <b>+5</b> on a hold; it is saved only when you tap plus or type it.</p>
   <p><b>Grey Loads</b> are the set above, or today's suggested load.</p>
   <p><b>Auto-Mark</b> (<b>Settings</b>): a set ticks itself when you leave its reps field.</p>
   <p><b>A Missed Set</b>: type 0 reps and tick it (auto-mark ticks it too). It is kept and shown as missed. The next target reads it as a set short of the range, so it never earns a step up, and as 0 reps, so the last target repeats. The next set's grey numbers come from the last set you completed.</p>
   <p><b>A Number Far Off</b> asks before the set is logged, <b>Log It</b> or <b>Fix It</b>: reps over ${ODD_REPS} and more than ${timesWord(ODD_REPS_TIMES)} the top of your range or your most ever, whichever is more, or a load more than ${timesWord(ODD_SESSION)}, or under ${shareWords(1 / ODD_SESSION)} of, the heaviest set you ticked today, or more than ${timesWord(ODD_BEST)} the heaviest you have logged on the exercise (rules of thumb, to catch a slipped digit or the other unit). On a bodyweight lift, so does added load of ${pctOf(ODD_ADDED_BW)}% or more of your bodyweight, or more than ${timesWord(ODD_ADDED_BEST)} the most you have added (rules of thumb too). So does a load under the empty bar, on any set of a lift on the full bar typed as the total (the bar in <b>Settings</b>, or the exercise's own).</p>
   <p><b>RIR</b>, reps in reserve: how many more reps you could have done. Tap a set's RIR box for 0 to ${RIR_CALL_TOP} (Settings can switch it to half reps or RPE; RPE ${effAt('rpe', 2)} is RIR 2). ${off ? 'RIR is off in <b>Settings</b>, so every working set counts as hard.' : `It is optional: a set without one counts as hard, and no PR, trend, or target needs it. Where effort is read, as in the grey reps at a new weight, a blank reads as your usual RIR on that lift once you have rated ${RIR_USUAL_MIN} of its sets in ${CAL_WEEKS} weeks, and until then as 0.`}</p>
   <p><b>RIR Check</b>: once you have rated your sets in ${CAL_OFFER.sessions} sessions, one machine or cable exercise may ask for one set to failure, to see how far your RIR calls are off. <b>Not Now</b>, or finishing without it, waits ${CAL_OFFER.weeks} weeks.</p>
   <p><b>Last</b>, beside each set, is what you did on that set last time at your working weight, from the session named above the sets; a top single or lighter sets stay in that line. <b>W and D</b>: tap a set's number once for a warm-up, twice for a drop set. <b>+ Drop</b> beside + Set adds one at about ${pctOf(DROP_START)}% once a set is done; warm-ups are in the exercise's ⋯ menu.</p>
   <p><b>What Each Set Counts Toward</b></p>
   ${setTable()}
   <p><b>Supersets</b>: an exercise's ⋯ menu, Superset with the next one (Finish then offers to keep it in your plan), or <b>Plan</b>'s <b>Superset with Next</b>. The rest timer waits until the partners are done, and session minutes leave out the rest between them.</p>
   <p><b>The Next Sets Adjust</b> after a set that was clearly off plan, on the sets whose load is still the app's (never one you typed). Down: no reps at all, ${CLEARLY_OFF} or more under what this load was expected to give, or fewer than are fine at first on a new one, to the heaviest load that set says fits the bottom of the range with your target RIR and ${numWord(TIRED)} rep for tiredness. Up: ${CLEARLY_OFF} or more reps past the top, or a set rated clearly easy whose reps with those left reach the top, to the heaviest load that fits the middle of the range, at most ${pctOf(MOST_UP - 1)}% more. With no load that fits, the same one for the top of the range or more. A set you don't rate is read at your target RIR, and you never have to rate one. <b>Clearly Easy</b> is ${CLEARLY_EASY.over} or more in reserve over your target, or ${CLEARLY_EASY.top}; less is within the error of a rating. On a first session back after a break, any set in the range that shows more strength moves them up, for the bottom of the range with ${BACK_RIR} or more in reserve, never past the load from before the break. Doing what was asked never brings the load down. Keep stays on your load. After a raise, the target names the new load, and every rep at the target's own load or heavier counts toward it, also when a later set brings the load back down. Type the old load over the raise, and the target stays as it was. Not on a lighter day, a deload, a past workout, an injured area, an assisted lift, a timed hold, or a bodyweight lift never done with added load. <b>Settings</b>, <b>Rest Timer and Logging</b> turns it off.</p>
   <p><b>+ Set and − Set</b>: − Set takes an empty row first and asks before a filled one. Removing anything you entered asks first, and Undo follows.</p>
   <p><b>Muscles Worked</b>, in an exercise's ⋯ menu, shows what it trains on the body: the main muscle in your accent colour, helpers lighter (they count ${shareWords(HELPER_CREDIT)} a set). Flat or 3D, as on Today's map. The exercise editor shows the same as you pick the muscles.</p>
   <p><b>Order</b>: drag an exercise by its ⠿ to move it, or use the arrow keys on the ⠿, or Move up and Move down in its ⋯ menu. A superset split by a move becomes two single exercises. An exercise you start ahead of ones not yet touched moves up, to just after the last one you started.</p>
   <p><b>An Exercise You Add</b> takes its sets and rep range from your routine when it is on a day there; otherwise from its own last full session (the range from <b>Your Training</b> when that sets one); otherwise the start for a new exercise. Finish offers to keep it in the day, with a normal day's sets.</p>
   <p><b>Swap</b>: sets you did stay with the old exercise; the new one takes the sets left, with its own rep range and rest when it has them in your routine.</p>
   <p><b>Finish</b> saves the ticked sets and asks about any with reps but no tick. <b>Discard</b> asks only when something was entered.</p>
   <p><b>A Past Workout</b>: tap an empty past day in the bar, or <b>History</b>, <b>Log a Past Workout</b>. Targets and PRs read as of that date. It is never set up as a deload, since the app does not know which day a deload week began: type what you did.</p>`
    ],
    [
      'rules',
      'How Targets Are Set',
      `<p class="muted">These are estimates from your log, not medical or coaching advice. Adjust them to how you feel on the day, and stop on pain.</p>
   <p><b>In short.</b> Your target comes from your last full session. Every set at the top of the range: more weight, once the next weight still gives enough reps. Every set far short of the range: less. Anything else: same weight, more total reps. During a session, the next sets change only after a set that was clearly off; anything else, the same load, with last time's reps in grey. No target asks for more reps than the top of your range: past it, reps are yours to choose. Loads show in grey, taken when you tick the set. A load you type is never changed. Every target on the session screen has an i beside it, Why this target, which gives the reason for that exact number and what makes the load go up next. The details follow.</p>
   <p><b>A target is not a record.</b> The target is what to beat in today's session, worked out from your last full session of that lift. A record is the best you have ever done: the heaviest set of a lift shows while you train it, and every record is under <b>Stats</b>, <b>Records</b>, <b>All-Time Bests</b>. A PR is the moment you set one, and it is announced as you log the set, on any day. Lifts you did before this app count the same way once they are in: <b>History</b>, <b>Log a Past Workout</b>.</p>
   <p>Each exercise progresses from its <strong>last full session in the rep range you plan for it that day</strong>, so the same lift on a heavy day and a light day progresses on each separately. A range not used within ${IN_USE_DAYS / WEEK_DAYS} weeks of training before your latest session of the lift (time on a break of more than ${BACK_DAYS / WEEK_DAYS} weeks is not counted) starts from that latest session instead.</p>
   <p><b>Working Weight</b>: the weight you did the most sets with (the heavier on a tie), ignoring anything under ${pctOf(WORK_FLOOR)}% of your heaviest. One or two heavy top sets before back-off sets count for bests and PRs; targets, grey reps, and trends follow the back-off sets.</p>
   <p><b>Every Set at the Top of the Range</b>: the next weight, one load step up (below). Where that would leave you more than a rep under the range, the next smaller step is taken instead (5 lb where a bar goes up 10). A new load often gives fewer reps than the range at first: two thirds of the bottom of the range is enough (5 of 8, 3 of 5), and the target says so.</p>
   <p><b>When the Next Weight Is a Big Jump</b>: 25 lb after 20 lb is a quarter more. The load stays, for the top of the range or more, and the target says how many reps in every set bring the next one, never more than ${PAST} past the top. Every set at the top ${numWord(STUCK_RUN)} workouts in a row brings it too, so you never wait for good: the first set finds out, and if it's too heavy the sets left go back to the weight before. On a bar, plates, or dumbbells, a jump of more than ${stepWords(FREE_JUMP, kg)} is asked for only when your own reps say you can do it.</p>
   <p><b>A Step That Came Back Down</b>: for ${FAILED_DAYS} days that load, and any heavier one, is not asked for again until you do one more rep a set than you did before it, and a smaller step is taken where you have one. A big jump you tried yourself and couldn't do counts the same.</p>
   <p><b>Load Steps</b>: the target and the plus and minus buttons move a lift by the same step. With none set on the exercise and no rack in <b>Your Gym</b>, it depends on how the lift is loaded and how heavy it is now:</p>
   <table class="t u-mb10">${STEP_ROWS.map(([name, k]) => `<tr><td>${name}</td><td>${stepTable(k, kg)}</td></tr>`).join('')}</table>
   <p>These follow common practice, not a study. A step you set on a lift is used exactly. <b>Plan</b>, <b>Load Jump %</b> makes it a share of the load instead, in whole steps.</p>
   <p><b>Dumbbells and Kettlebells</b> step by what your rack has: with no load step set on the exercise, the step fits every load you logged on it in the unit on screen (12, 14, and 16 kg is a rack in 2 kg steps; 12.5 and 15, one in 2.5).</p>
   <p><b>Hold the Weight</b> (in a workout's ⋯ menu under <b>Load Step</b>, or in <b>Plan</b> under <b>Load</b>): last time's sets at last time's weight, every time, until you change it. The next sets don't move, and the lift is never said to have no gain. A lighter day, a break, and an injury still take the load down, and PRs still count. <b>Push Me to Progress</b>, in <b>Settings</b>, does the same for every lift when it is off.</p>
   <p><b>Otherwise</b>: the same load; beat last time's total reps over the same number of sets, a set past the top of the range counting as the top. One set under the range among the others shows the bottom of the range as its grey reps, so one bad set is not the next plan. A session clearly below your usual repeats the last target (One rule for every session, below); a second in a row is your usual.</p>
   <p><b>Well Past the Range</b> (every set ${CLEARLY_OFF} or more reps over the top, or rated clearly easy): straight to the heaviest load your estimate says fits the middle of the range, at most ${pctOf(MOST_UP - 1)}% more.</p>
   <p><b>Too Heavy</b>: when no set reaches two thirds of the bottom of the range, the load goes down to the heaviest one your estimate says fits the bottom of it, but never under one you did in the range the last time you used it, in your last ${numWord(HELD_RUN)} workouts. One bad day at a load you did in the range the time before is asked for once more; a second in a row goes down. When every set is under a rep range by less than that for ${numWord(STUCK_RUN)} workouts in a row and your reps aren't rising, it goes down the same way. Move a lift to a range of more reps, and its load moves to one that fits at once.</p>
   <p><b>Stuck</b>: on a plan of one number of reps (5 x 5), a set missed at one load ${numWord(STUCK_RUN)} workouts in a row takes about ${pctOf(1 - BACK_OFF)}% off, by the nearest load you have, then the usual steps take you back up. Where the nearest load is the one you're on, as on light dumbbells, it stays. On a rep range the same is offered on a lift with no gain, or one that is down, as <b>Back Off</b>, and never done for you. Until the lift is back at the old load, nothing is said of its trend. A rule of thumb.</p>
   <p><b>Workouts Cut Short</b>: a set under your plan is a miss whatever came after it, the same load, lighter sets, or leaving. Once or twice the load stays; the third workout in a row brings it down. Leaving with every rep made asks for the same again, and three in a row, with at least half your sets done, count as three full workouts.</p>
   <p><b>The First Session of a Close Variation</b> (a hammer curl after DB curls, a front squat after back squats) starts from the related lift's last full session in the last ${KIN.days} days: about ${pctOf(KIN.isolation)}% of its estimate (${pctOf(KIN.compound)}% on a compound lift), for the middle of the range with ${numWord(FATIGUE_RIR)} more rep in reserve, rounded down. Only between lifts a coach would compare, such as two kinds of bench press, squat, or deadlift, or two curls with the same equipment (our judgement, not a measurement). Machines, cables, and anything else ask you to pick a load, since two machines' numbers do not compare. The card says it as a guess from that lift.</p>
   <p><b>Make a Variation</b> (in an exercise's ⋯ menu, or in <b>Edit Exercise</b>): a copy of the lift under a new name, its muscles, equipment, and settings with it. <b>Separate</b> is a lift of its own, with its own history, targets, and PRs; its first load is a guess from the lift it was made from, when that lift was done in the last ${KIN.days} days on the same equipment, loaded the same way. <b>Counts With</b> is the same lift under another name: its workouts are that lift's history, targets, and PRs, shown by the variation's name. The app never decides on its own that two lifts are alike.</p>
   <p><b>Load Due</b> (on Today and <b>Stats</b>): your last ${numWord(DRIFT_N)} sessions of a lift in its range at the same load and at least the same reps, with the reps in reserve on its top set rising by 1 or more, so the load is getting easier (a rule of thumb), and today's target is at more load. Not on a lift on a break today: the way back sets the load.</p>
   <p><b>At the Heaviest Load Available</b> (set on the exercise), or with a load step of 0: the top of the range or more, then harder reps.</p>
   <p><b>Assisted Machines</b>: less help is progress. <b>Timed Holds</b>: add seconds, then load. <b>Bodyweight Lifts and Holds Never Done with Added Load</b> (push-ups, pull-ups, a hanging leg raise, a plank): more reps or seconds, then harder ones or a little added load when you type it; the app never adds load you did not use.</p>
   <p><b>Back After More than ${BACK_DAYS / WEEK_DAYS} Weeks off a Lift</b>, up to ${awayWords(LONG_BREAK_DAYS)}: about ${pctOf(LIGHT_SHARE)}% of its last working weight, with ${BACK_RIR} or more reps in reserve (rule of thumb). The ${BACK_DAYS / WEEK_DAYS} weeks is a rule of thumb for where a break begins: strength falls the longer a lift is left. That first session back is the lift's new start: its trend starts again from it, never drawn across the break. Until the lift is back at its load from before the break, each full session sets the next load: what its sets say fits your usual reps, never lower than the load you did and never past that load (rule of thumb). Back at it in fewer than your planned sets, the next session asks every set at it, for the fewest reps you did there. Then the usual rules. A Lighter day or a deload as the first session back sets no target, so the session after it is still back. A timed hold comes back the same way, at its load, holding about ${pctOf(LIGHT_SHARE)}% as long.</p>
   <p><b>Back After More than ${awayWords(LONG_BREAK_DAYS)} off a Lift</b>, it starts fresh, as a lift never done: pick a load for your first session back and the next is worked out from it, so nothing from before the break is asked of you (rule of thumb: after that long, the strength left varies too much to guess). Your records stay. All-time bests keeps the best you ever did and, beside it, your best since you came back; a set is a PR only when it beats every set you ever did, and the recap says when you beat your best since you came back.</p>
   <p><b>Your Gym</b> (Settings): the dumbbells, kettlebells, plates, and stack steps you have. Suggestions stay on them, and a weight you type for a dumbbell counts as the nearest one.</p>
   <p><b>Machine</b> or <b>Equipment</b> (in an exercise's ⋯ menu during a session, or tap its name on the card; Machine on a machine, cable or Smith machine lift, Equipment on any other): what the lift was done on, by the names you give, and <b>Add a Machine</b> or <b>Add Equipment</b>; a lift's first workout lists the one you are on. ✎ names one, and keeps how you set it (seat, pins, handles); a name you gave on another lift is one tap. A machine lift's note sheet asks for the same two above the day's note. The card says them under the lift ("Machine: Hammer Strength · Seat 4"). One with no name shows the weight last done on it. Each keeps its own targets, PRs, bests, and trend, so a harder machine never reads as a lighter day and an easier one never makes a PR; pick one you used before and its numbers pick up where they were. Two that are really the same: ✎, then <b>Join with Another Machine</b>, and their workouts count as one history. <b>Separate</b> takes them apart. One added starts as a first time on it: add one only when the loads there don't compare (plates and dumbbells weigh the same at every gym). Each machine also keeps its own kg or lb; on a machine or cable lift, tap the <b>lb</b> above its sets to say whether the machine it is on is loaded with a stack or plates, and you type the total on it either way. A lift stays on what it was last done on until you pick another. Its sets and volume count as one exercise either way. Picked the wrong one? Edit the session in <b>History</b> and pick the right one there.</p>
   <p><b>One rule for every session.</b> A session sets the lift's next target only at its usual load and reps for its usual sets. Its usual is the middle of that session and the ${numWord(USUAL_BEFORE)} before it in the range (not counting ones done lighter); its usual sets are never more than the plan asks, and in a session on a day of your routine they are the sets the plan gave the lift that day, once a session has done that many, so fewer sets than planned never become the usual there; a blank session saves, with each lift your routine plans, the sets of its day nearest to what you did, among the days that plan it in that session's rep range (the fewer on a tie), and is held to them the same way; in Freestyle (Today opens blank) it saves none, and your own sets lead. Each session keeps the plan it was done to, so a plan changed later never rereads the sessions before it; sessions saved before version 2.12 read their own sets. A set counts toward them when its load is within ${shareWords(1 - LIGHTER_LOAD)} of the session's working weight, or at the usual load (rule of thumb): a last set tried a step up, or sets lowered after a hard first one, still count, and a back-off set ${shareWords(1 - LIGHTER_LOAD)} or more lighter does not. Sets past the usual count are left out when a session is compared with its usual. With fewer sets, or reps clearly under the usual at no heavier load (more than ${pctOf(1 - USUAL_SHARE)}% by strength, a rule of thumb), the target repeats, and the session still counts for its trend and PRs; two such sessions in a row are the new usual, and the app follows, except that fewer sets than the plan asks stay short. A heavier load than the ${numWord(USUAL_BEFORE)} before is a step up, never short of the usual by its reps. A session done lighter sets no target and no trend. The same holds on a lighter day or in a deload: a lift done there at its usual load and reps is read as on any day, and its own sets were cut by the day, so they never become its usual.</p>
   <p><b>Last</b> is the most recent session of the lift in that day's rep range (the most recent of all when the range is new), labelled fewer sets, below usual, lighter, or deload when it was. When it did not set the target, the next target comes from the last full session, and the i beside the target names its date; grey reps come from that session too after one below usual or done lighter.</p>
   <p><b>A Deload</b>: ${shareWords(LIGHTER_SET_SHARE)} the sets (rounded up), about ${pctOf(LIGHT_SHARE)}% of the load the normal day would ask for (or of last time's, if lower), by the load you have nearest it, never under the empty bar on a full-bar lift: the same load where that is nearest, as on light dumbbells, whose next pair down can be half as heavy. The bottom of the range, ${LIGHT_RIR} or more reps in reserve. A week with ${LIGHTER_WEEK_WORDS}, stays out of the weekly volume average (a lift done there at its usual load with fewer sets than usual counts as done lighter for this, the sets cut on purpose), and so does a week with a rest day or a workout skipped; each lift done lighter stays out of its trend. On a lift's chart a session left out of its trend is a hollow point the line passes by, one held for an injury is ringed in red, and on the weekly charts a week left out is striped and named; all still count in what you lifted.</p>
   <p><b>Lighter Sessions You Did Not Mark</b> (an imported deload, say) are spotted from the numbers: a lift's heaviest weight at least ${pctOf(1 - LIGHTER_LOAD)}% under its previous ${numWord(LIGHTER_REF)} sessions and its strength at least ${pctOf(1 - LIGHTER_READING)}% under. Kept in <b>History</b>; like a deload, no target or trend. A session with half or more of its lifts done lighter, marked or read, is a lighter session, and a week with more than half its sessions lighter is left out of the weekly averages. Lighter sessions in a row against the same earlier sessions, ${numWord(NEW_LEVEL.sessions)} or more over ${NEW_LEVEL.days / WEEK_DAYS} weeks or more, are a new level, not a deload, and count again; the week they began in stays a lighter week, unless most of the lifts lighter that week stayed there too. Rules of thumb.</p>
   <p><b>An Exercise Stopped Early</b>, or cut by <b>Short on Time</b>, is read by the rule above: with fewer sets than usual it sets no target, and still counts toward its trend. Finish asks first when sets are left.</p>
   <p><b>Make It Lighter</b>, after a low check-in, changes only the exercises not started yet. What you already did at full effort still sets next time's target.</p>
   <p><b>An Injury</b> flagged on a muscle or a joint (knee, hip, shoulder, elbow, wrist) with <b>Take a Break</b> pauses targets for exercises that load it and caps their load at last time. Flagged for a week or two, the card asks after it how you are. Cleared, you pick: <b>Ease Back In</b> (the first session of each of those lifts ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}%) or <b>Pick Up Where I Left Off</b> (the targets from before).</p>
   <p><b>Changes Apply at Once</b>: a new load step, rep range, or heaviest load reaches the exercises in your session that you have not started yet.</p>`
    ],
    [
      'stats',
      'Volume and Stats',
      `<p><b>A Hard Set</b> is a working set at RIR ${HARD_RIR} or less${off ? ' (with RIR off, every working set)' : ''}. Helper muscles count ${shareWords(HELPER_CREDIT)} a set; which muscles are helpers on each lift is the library's own call, a rule of thumb. With <b>Count ${halfLbl()} as Half a Set</b> on in <b>Settings</b>, a working set past RIR ${HARD_RIR} counts ${shareWords(HALF_SET)} toward your weekly sets and targets, planned ones too (rule of thumb); estimates, PRs, recovery, and the per-workout flag still count hard sets only.</p>
   <p><b>Weekly Targets</b> follow your plan: for each muscle lifters train directly for size (${TARGETED_SAID}), the number to reach is what the routine you use holds for it in a week, up to the usual range. Change the routine and it changes that day; a past week is read against the plan it had. On a cycle that isn't 7 days long, a week is the average over the cycle. To aim for a number of your own, type it in <b>Settings</b>, <b>Weekly Set Targets</b>, or raise a priority muscle's in <b>Your Training</b>; yours always wins, and <b>Follow My Plan</b> takes it off again. ${upFirst(NEVER_SAID)} can't be raised there, only typed. Every other muscle (${TRACKED_SAID}) is tracked only: counted and shown, with no target, until you give it one with <b>Set a Target</b>. So is a muscle your routine doesn't train, and every muscle in Freestyle.</p>
   <p><b>The Usual Range</b>: ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} hard sets a week for a major muscle is typical in the studies, not a pass mark: fewer still build muscle, more slowly, and each set past it adds less. <b>Plan</b>, <b>Weekly Volume</b> names the major muscles your plan holds under it. Past ${FAR_ABOVE} a week a muscle reads far above the usual range.</p>
   <p><b>Below Target</b> means at least one whole set short in the weekly average. The advice for it is the same on Today and <b>Stats</b>, in this order: the planned workouts, when you make fewer than planned; then every planned set; and sets to add only for a target you set or raised, ${SETS_ADDED} a week at most. On a routine run as a cycle, weeks can differ in which of its days fall in them (two days in turn, three times a week). A muscle short only because of that reads <b>On Plan</b> when every session and set the cycle had due in those weeks was done. The radar and the bars under <b>Muscles</b> on <b>Stats</b> measure each muscle and region against its target, or against the usual range where it has none, so on or past the ring is on target. Both average the weeks picked there, your last ${AVG_WEEKS} full weeks unless you pick 2 or 8, from the week after your first.</p>
   <p><b>Planned Sets</b> count the same way: a set planned at RIR ${HARD_RIR + 1} or more is not a planned hard set, and in a deload week the target is halved.</p>
   <p><b>More than ${SESSION_CAP} Sets</b> for one muscle in one workout are flagged: past about that, an analysis of many studies could no longer detect extra growth (rule of thumb).</p>
   <p><b>Three different numbers.</b> The <strong>target</strong> at the top of a lift is what to beat today, from your last full session by the rules above; the load it asks for is grey in each row. The <b>Estimated 1RM</b> (best estimate) is what one all-out rep would be. It comes from a set's weight and reps: Brzycki up to ${BRZYCKI_TOP} reps, Epley at ${BRZYCKI_TOP + 1} to ${E1_MAX_REPS}, and none above. It is a gauge of strength that moves a few percent from one test to the next, never a load to try. It is shown for compound lifts with a weight of their own; isolation and bodyweight lifts show their best set. A rating never changes it, a PR, or a trend.</p>
   <p><b>Which Way a Lift Is Going</b> is one word, the same on <b>Stats</b>, on Today, in the workout, and from the Coach. A straight line is drawn through the lift's last ${LINE.days / WEEK_DAYS} weeks, each workout read as the average of its planned sets at its working weight. Only weight and reps count: you never have to rate a set. Each rep range and each machine is read at its own level: a heavy day and a light day, or a month of 10s then 5s, is not a change. <b>Up</b>: the line rises by more than its margin. <b>Down</b>: it falls by more than its margin, and by ${REAL_PCT}% or more. <b>No Gain</b>: ${LINE.hold / WEEK_DAYS} weeks or more that rule out a gain of ${REAL_PCT}% in ${LINE.days / WEEK_DAYS} weeks, about the least that isn't one day to the next. <b>No Clear Change</b>: none of these. <b>Too Early to Tell</b>: under ${LINE.workouts} workouts, or under ${LINE.from / WEEK_DAYS} weeks. Up and Down last only while the last ${LINE.hold / WEEK_DAYS} weeks go on at half that pace or more. When they don't, those weeks are read alone: a lift that climbed, then stood still, isn't still up. One odd day isn't on the line: a workout ${pctOf(ODD)}% or more off the one before it and the one after. The word also has to hold without the latest workout, so one good or bad day never decides it. No gain is a fact, not a fault: the longer you train, the slower gains come. The margin is a 90% range; the weeks and percentages are rules of thumb.</p>
   <p><b>What the Line Reads</b>: every workout since the last break of more than ${BACK_DAYS / WEEK_DAYS} weeks, one with fewer sets included. Left out are lighter days, deloads, a workout held for an injury, the way back up after <b>Back Off</b>, and drop sets. A bodyweight lift is read at your latest weigh-in for every workout, so the scale alone never moves it. A timed hold is read by its seconds, and a bodyweight lift with no weigh-in yet by its reps, at the load you use now. Nothing is said of a lift out of your routine, one with its weight held unless it is up, or one at its heaviest load with every set at the top of the range. <b>Weight Lifted</b> is load times reps; it falls when the load goes up and reps come down, so it is shown as a number, not as progress.</p>
   <p><b>A Lift on Stats</b> says its word, the weeks it covers, and the sets that show it: the better set of its first two workouts and of its last two. When the later one isn't stronger, only the word is said. The percentages are behind its i. After no gain, or down, comes what to do next: more weight where the next target has it, else <b>Back Off</b> where it is offered. When no more lifts are up than down, a lift that is down says to check sleep and recovery instead: tiredness shows in every lift, not in one. <b>Next Session</b> is the target its next workout will show; there are no predictions of where a lift will be.</p>
   <p><b>Goals</b>: on <b>Stats</b>, a lift's card under <b>Strength</b>, <b>Set a Goal</b> for a lift as a load for a number of reps (100 x 5). It is reached when a working set matches it, that load or more for those reps or more. Until then it shows how close your best estimate from the last ${BEST_WEEKS} weeks is to what the goal takes done to failure, and, on a compound lift you load as a total, about how much load is left for those reps. It gives no date: your session targets are the steps toward it. On a bodyweight lift the load is the added load.</p>
   <p><b>PRs</b> come from weight and reps alone: a rating never makes one or takes one away. A <b>Weight PR</b> is more weight than any earlier set of the lift (less help on an assisted one); a <b>Best Estimate</b> is a set of ${E1_MAX_REPS} reps or fewer stronger than every set before it, called just a PR on a lift that shows no estimate; a <b>Rep PR</b> is more reps at a load than ever before, counted only when the set is at least ${pctOf(REP_PR_SHARE)}% as strong as your strongest before it (a rule of thumb: 40 x 10 after 95 x 5 is not a PR). A set that is more than one shows the first of these. A load in the other unit, after a change of units or gyms, is read as the earlier load it stands for when it is the nearest load over it on its own spacing (a rule of thumb: 155 lb after 70 kg, which is 154.3 lb, is not a weight PR; 157.5 lb is). PRs count on any day, a lighter day, a deload, and an exercise made lighter included, and are announced as you log the set. Only a set stronger than every earlier one, this workout's sets included, is announced. The formulas of the estimate compare them, at any number of reps; beside a set of ${E1_MAX_REPS} or fewer, a longer one counts as ${E1_MAX_REPS}. On a hold, a core lift, or a bodyweight lift with no weigh-in, no formula compares two loads, so more weight or more reps is enough. A heavier set that is not stronger is named in the recap as heaviest yet. Counting them all made each load step a PR. On a bodyweight lift a record is the set you did, judged at what you weighed that day, so a weigh-in never makes one or changes one.</p>
   <p><b>A Lighter Week</b> is offered, never due. When ${numWord(LIGHTER_ASK.lifts)} or more main lifts (compound lifts with an estimate) are down at once, and more are down than up, the Coach names them: check sleep and food first. Not when your bodyweight goal is to lose. After ${LIGHTER_ASK.weeks} full weeks in a row, with fewer than half your main lifts up, Today offers one: a full week is ${FULL_WEEK.workouts} workouts or more, no more than ${numWord(FULL_WEEK.short)} short of your plan, and not a lighter one. Neither comes within ${DELOAD_GAP_DAYS / WEEK_DAYS} weeks of a lighter week (${LIGHTER_WEEK_WORDS}), a rest week, or a week with nothing trained in it. Lifts that hold still are no reason for one. The counts are rules of thumb.</p>
   <p><b>Strength</b> on Stats shows wins and weak spots, never a count of lifts with no gain: no one beats every lift every month, and most lifts hold for weeks between steps. <b>Moving Up</b> lists the lifts whose word is up. <b>By Muscle</b> reads a muscle from its lifts: rising if a lift is up with none down; falling if one is down with none up; some up, some down if it has both; no gain if none has moved but one shows no gain. A <b>Weak Spot</b> is a muscle falling or with no gain. A muscle no lift trains directly is read from ${numWord(HELPER_LIFTS)} lifts or more that help train it, and says so. A lift with no gain is said on its own card and in its workout.</p>
   <p><b>Weekly Averages</b> use the weeks you trained of the last ${AVG_WEEKS}, starting the week after your first, or after your first back from over ${BACK_DAYS / WEEK_DAYS} weeks off (${FIRST_WEEK_REASON}). After two weeks or more with nothing logged, weeks are judged from the one you came back in, so the time away is not counted as missed. A lighter week (${LIGHTER_WEEK_WORDS}), a rest week, or a week with a break is swapped for an earlier one. A break is a workout skipped with <b>Skip It</b>, or a rest day where one was planned. <b>This Block vs Last</b> leaves the same weeks out and names them; with no other week to read, both average the lighter ones. A week with no training is left out rather than counted as zero, and when ${MISSED_WEEKS_SAID} or more of the ${AVG_WEEKS} were missed the Coach says so first.</p>
   <p><b>Consistency</b>: weeks with at least as many sessions as the routine you trained that week planned (one session, when <b>Today Starts With</b> a blank session). Each session records what its routine planned then, so changing or deleting the routine later does not rescore its weeks; sessions from before that record began read the routine as it is now. A cycle that is not a week long asks for the fewest sessions any 7 days of it hold: every other day is 3 in some weeks and 4 in others, so 3, for the streak, adherence, and This week alike. Rest weeks are skipped. A workout of last week still open makes that week wait until this one ends, when finishing it is all the week needs. At 0, the line under the streak says what was missed; marked as a rest day, the week counts again.</p>
   <p><b>Stats</b> opens with three tiles: workouts this week against your plan, the streak, and the lifts with a PR in the last ${RECENT_WEEKS} weeks, each lift counted once however many PRs it set, with the ${RECENT_WEEKS} weeks before once your log covers them. <b>Work Toward</b> lists your goals, then <b>Within Reach</b>: a lift whose last top set, done with ${numWord(REACH_REPS)} more reps or fewer at the same weight, would be a PR by the rule above (rule of thumb). <b>Records</b> lists each lift's latest PR of those weeks; with none, your latest ever, since most weeks set none. <b>Muscles</b> averages the last 2, 4, or 8 full weeks, ${AVG_WEEKS} unless you pick another; the radar, the bars, and the muscle it names read the same weeks. The bars show the muscles with a target; tap <b>Show More</b> for the rest. <b>This Block vs Last</b> compares the block under way with the one before it: a block runs ${BLOCK_WEEKS_DEFAULT} weeks unless you pick another length, and <b>Auto</b> ends one at a lighter, rest, or missed week. <b>Weight Lifted</b> shows load times reps week by week; it drops when loads go up and reps come down, so it isn't progress on its own.</p>
   <p><b>Bodyweight Lifts in Totals</b>: weight lifted counts your bodyweight at that day's weigh-in; trends and charts count it at your latest. That is all of it on pull-ups, chin-ups, and dips, as lifting studies count them; ${pctOf(BWF.pushup)}% on a push-up and ${pctOf(BWF.declinePushup)}% with the feet raised, measured on force plates; on the rest an estimate from body-segment weights, which <b>Your Own Exercise</b> can change. With no weigh-in they count only the weight you add. The workout shows your sets as you did them.</p>
   <p><b>Bodyweight</b>: the chart draws a ${WEEK_DAYS}-day average. The rate a week is one line through your weigh-ins of the last ${BODY.days / WEEK_DAYS} weeks, with its margin, once ${BODY.least} of them over ${BODY.over / WEEK_DAYS} weeks or more agree closely enough to say one. <b>Waist to Height</b>: ${whtrBands(String)}.</p>`
    ],
    [
      'plan',
      'Plan and Your Own Exercises',
      `<p>A routine has days, and each exercise has sets, a rep range, a target RIR, rest, and a load step. The <b>Target RIR</b> is ${DEFAULT_PLAN.rir} unless you change it, a rule of thumb: muscle growth improves as sets end closer to failure, but going all the way to failure grew muscle no more than stopping 1 to 2 reps short and costs more fatigue. Some lifts in the ready-made routines use 0 or 2. A <b>Numbered Cycle</b> runs Day 1, 2, 3 in order, so a missed day waits; <b>Fixed Weekdays</b> pin each day to a weekday. A ready-made routine a week long asks <b>When Do You Train?</b> The weekdays you pick pin its days; <b>No Set Days</b> makes it a cycle. <b>Plan</b>, <b>Schedule</b> changes it.</p>
   <p><b>Your Own Exercise</b>: <b>Plan</b>, <b>Exercise Library</b>, <b>New Exercise</b>, or <b>+ New Exercise</b> when adding one. Set the primary and helper muscles, the equipment, what the number you type means (per dumbbell, total, per side, or stack), bodyweight or assisted, one side at a time, timed, Movement (compound or isolation), the load step, and the heaviest load available. Every number above uses them.</p>
   <p><b>Your Training</b> (Settings, and the routine picker on a first run) is optional. Strength starts new barbell, Smith, and machine compounds at ${S.repMin} to ${S.repMax} reps, ${S.rir} in reserve, ${S.rest / MINUTE_S} minutes' rest: heavier loads gave more strength for similar growth, and 3 minutes' rest beat 1. Both starts them at ${B.repMin} to ${B.repMax}; that and the ${B.rir} in reserve are rules of thumb. Under 1 year, whatever the goal, new exercises start at ${F.repMin} to ${F.repMax} reps; compounds stop ${F.rirCompound} reps short and isolation lifts ${F.rirIsolation}, a rule of thumb. Size keeps the defaults. Your routine changes only when you tap Apply, which raises rest but never turns a timer of 0 on; under 1 year it raises reps in reserve and keeps your ranges. <b>Priority Muscles</b> are kept longest by <b>Short on Time</b>, favoured by <b>Pick for Me</b>, and come first in advice; no target moves. <b>Raise Weekly Targets</b>, for up to ${numWord(FOCUS_MAX)} of them, sets theirs about ${pctOf(FOCUS_UP - 1)}% higher and asks no more than maintenance of the others, ${shareWords(MAINT_SHARE)} of the usual minimum; ${pctOf(FOCUS_UP - 1)}% is a rule of thumb, and targets you typed stay. With Strength, <b>Pick for Me</b> favours a heavy compound that shows no gain, is down, or is within ${pctOf(1 - STR_NEAR)}% of your best, rested, and not done for ${STR_REST} days (both numbers rules of thumb). <b>Days a Week</b> marks the ready-made routines that fit; every other day fits 3 or 4.</p>
   <p>Drag ⠿ to reorder exercises or move them between days, and to reorder days.</p>`
    ],
    [
      'sections',
      'Sections',
      `<p>Tap a section's title to fold or open it. Drag its ⠿ to move it; the order is kept. Each time the app opens, every section starts folded, except Sessions on <b>History</b>.</p>
   <p><b>More Sections</b>: when a tab has sections hidden, its bottom lists them; tap one to add it. The menu at the top right has Show, hide, or reorder sections. Settings, Layout shows or hides any section (nothing stops being tracked), and <b>Default Layout</b> goes back to how a new install starts.</p>
   <p><b>Your Settings</b>: <b>Settings</b> has <b>Your Training</b> (goal, days, minutes, and priority muscles), your gym's weights, the rest timer, auto-mark, RIR, units, theme, style, and accent, and weekly set targets. Appearance's Style is Standard or Sunset Coast, a neon night by the sea in Dark and a beach morning in Light; it brings its own colours, so the accent waits until Standard is back.</p>
   <p><b>kg or lb on One Lift</b>: when a lift's equipment is marked in the other unit, tap the lb or kg under its name in a workout and pick its unit. The lift keeps that unit and is on that unit's own weights, whatever the unit in <b>Settings</b> or <b>Your Gym</b>'s. Its loads, targets, steps, and charts follow it; a load already typed keeps the unit it was typed in. The unit beside a weigh-in field does the same for your scale. Totals that add lifts together stay in the unit in <b>Settings</b>, and every set shows as it was typed, in the unit it was typed in.</p>`
    ],
    [
      'data',
      'Your Data',
      `${where}
   <p><b>Deleted</b> sessions, cardio, and routines wait in <b>History</b>, <b>Recently Deleted</b>: the ${TRASH_MAX} most recent, for ${TRASH_DAYS} days, or until you delete them for good there. When one session was edited on two devices in ways that cannot be joined, the other copy waits there too, until you restore it or delete it. A ready-made routine removed unchanged is not kept, since <b>New from a Template</b> adds it again. Undo in <b>Settings</b> takes back the changes that offered Undo, one at a time, newest first, for ${UNDO_DAYS} days, and names each one before you tap it; after <b>Erase Everything</b>, the first page offers it.</p>
   <p><b>Import Workouts</b> reads notes, a spreadsheet, or an export from another app; you check everything before it is saved. On a first run, an import whose workouts repeat (most of them ${timesWord(IMPORT_REPEATS)} or more in its last ${IMPORT_WEEKS} weeks) also makes your routine; otherwise you pick the closest ready-made one. Its days come from the workouts' names (or from the lifts in them when the names are all alike) and keep each day's latest sets and rep range. Later on, imported workouts that match a day of your routine can join it, and weigh-ins come in for the days your log has none.</p>
   ${window.IRONLOG_APP ? '<p><b>Updates</b>: when "Update ready" shows, tap Update.</p>' : ''}
   ${report}`
    ],
    [
      'words',
      'What the Words Mean',
      `<p><b>Target</b>: what to beat today, a weight and the reps over its sets.</p>
   <p><b>Gray Numbers</b>: what the app suggests for a set. The checkmark saves them; type over them if you did something else.</p>
   <p><b>Working Set</b>: a set that counts, so not a warm-up, a drop set, or a missed one.</p>
   <p><b>Weekly Sets</b>: the working sets a muscle got in a week. A muscle that only helps counts ${shareWords(HELPER_CREDIT)} a set.</p>
   <p><b>PR</b>: a set better than every one before it: more weight, more reps at a weight, or a higher best estimate.</p>
   <p><b>Best Estimate</b>: the most you could likely lift for 1 rep, worked out from your best set.</p>
   <p><b>No Gain</b>: a lift you keep training that has not gone up in its last ${LINE.days / WEEK_DAYS} weeks.</p>
   <p><b>Deload</b>: a planned lighter week, ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}% of the weight.</p>
   <p><b>Reps in Reserve</b>, or RIR: the reps you could still have done when a set ended.</p>
   <p><b>Training Max</b>: the weight a plan's percentages are of, about ${pctOf(MAX_START)}% of your best.</p>
   <p><b>Drop Set</b>: a lighter set straight after one, with no rest. <b>Superset</b>: two lifts done in turn, with the rest after both.</p>`
    ],
    ['new', `What's New in ${DISPLAY_VERSION}`, NEWS.map(x => `<p>${x}</p>`).join('')],
    /* The studies behind the app's numbers, in one place (V 2026-11-08: tips say "rule of thumb" and the
       references live in the Guide). docs/EVIDENCE.md has each in full and every rule of thumb beside them. */
    [
      'sources',
      'Sources',
      `<p>Numbers come from these studies. Anything else the app calls a rule of thumb.</p>
   <p><b>Loads and Rep Ranges</b>: ACSM 2009; Schoenfeld 2017 (heavier loads, more strength, similar growth). <b>Rest</b>: Schoenfeld 2016 (3 minutes beat 1); Singer 2024 (no difference found past 90 seconds).</p>
   <p><b>Effort</b>: Robinson 2024 and Refalo 2023 (growth rises as sets end closer to failure; a hard set is one within ${HARD_RIR} reps of it, a rule of thumb); Refalo 2024 (going to failure adds little); Halperin 2022 (estimates and effort calls at higher reps).</p>
   <p><b>Weekly Sets</b>: Pelland 2025 and Currier 2026, the 2026 ACSM position stand (${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} hard sets a week is typical for a major muscle); Pelland 2025 (helper muscles count half). Remmert 2026 (past about ${SESSION_CAP} sets for a muscle in one workout, extra growth was too small to detect). <b>Maintenance</b>: Bickel 2011 (adults aged 20 to 35 kept their size and strength on a third of the sets they had trained with; those aged 60 to 75 lost some size) and Spiering 2021.</p>
   <p><b>Breaks</b>: Bosquet 2013 (strength falls the longer a lift is left). <b>Blocks and Lighter Weeks</b>: Rogerson 2024 (a survey of 246 strength and physique athletes: a lighter week about every 5.6 weeks); Coleman 2024 (a week off halfway through a plan brought no more growth and slightly less strength). <b>How Much Strength Moves from Test to Test</b>: Grgic 2020 (a one-rep max, about 4%, over 32 studies); Sigvaldsen 2023 (reps to failure and one-rep max in trained lifters, 2 to 3%).</p>
   <p><b>One-Rep Max</b>: Brzycki 1993, Epley 1985; Nuzzo 2024 (estimates spread too far past ${E1_MAX_REPS} reps, so none is made there). <b>Push-Ups</b>: Ebben 2011 (about 64% of bodyweight). <b>Long-Length Lifts</b>: Maeo 2021 (seated over lying leg curls), Maeo 2023 (overhead over pushdown triceps work), Kinoshita 2023 (standing over seated calf raises). <b>Waist to Height</b>: NICE 2022.</p>`
    ]
  ];
  const open = m.open || '';
  return html`<div class="sheet guide" role="dialog" aria-modal="true" aria-labelledby="guideH"><div class="sheet-h"><h3 id="guideH">Guide</h3><button class="ib" aria-label="Close" data-act="mClose">✕</button></div>
  ${T.map(([k, t, b]) => html`<details class="gsec" data-g=${k} ?open=${open === k}><summary>${t}</summary><div class="gbody">${markup(b)}</div></details>`)}</div>`;
}
