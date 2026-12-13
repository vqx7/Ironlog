/* The Guide: it must say what the code does, so its words change with the
   rules they state. */

import { andList, numWord, orList, pct1, pctOf, shareWords, timesWord, MINUTE_S, WEEK_DAYS } from './util';
import {
  BACK_DAYS,
  BACK_RIR,
  BEST_WEEKS,
  LONG_BREAK_DAYS,
  BRZYCKI_TOP,
  CLEARLY_OFF,
  DRIFT_N,
  DAY_SWING_PCT,
  DELOAD_GAP_DAYS,
  DROP_CREDIT,
  DROP_START,
  E1_MAX_REPS,
  E1_MAX_RIR,
  EARLY_SESSIONS,
  FATIGUE_RIR,
  FIT_MAX_RTF,
  GROW_PCT,
  HALF_SET,
  HARD_RIR,
  HELPER_CREDIT,
  JUMP_CAP,
  JUMP_CAP_EARLY,
  JUMP_CAP_LIGHT,
  JUMP_COMPOUND,
  JUMP_ISOLATION,
  LIGHTER_LOAD,
  LIGHTER_READING,
  LIGHTER_REF,
  LIGHTER_SET_SHARE,
  LIGHT_LIFT_KG,
  LIGHT_SHARE,
  MUSCLE_TREND_MIN,
  NEW_LEVEL,
  PACE_DAYS,
  PACE_MIN,
  PACE_N,
  REP_PR_SHARE,
  RIR_CALL_TOP,
  RIR_TREND,
  SESSION_CAP,
  SHORT_MIN_SETS,
  STALL,
  TREND_MAX_RTF,
  TREND_MIN,
  TREND_WEEKS,
  USUAL_BEFORE,
  WORK_FLOOR
} from './formulas';
import { DEFAULT_STEP, EQUIP_STEP, LB } from './units';
import { MK, ML, TARGETED, TRACK_ONLY, USUAL_RANGE } from './library';
import { DEFAULT_PLAN, PROFILE_PLAN } from './routines';
import { FOCUS_MAX, FOCUS_UP, MAINT_SHARE, STR_NEAR, STR_REST } from './profile';
import { BW_EVERY_DEFAULT, REGION_WKS, REGION_WK_DEFAULT } from './layout';
import { TRASH_DAYS, TRASH_MAX } from './records';
import { BAND_RANGES } from './prs';
import { IMPORT_REPEATS, IMPORT_WEEKS } from './importing';
import { LIGHT_RIR, awayWords, effAt } from './format';
import { PICK_DAYS } from './analytics';
import { FATIGUE_STALLS, MISSED_WEEKS_SAID } from './coach';
import { AVG_WEEKS, DELOAD_ASK_WEEKS, FIRST_WEEK_REASON, LIGHTER_WEEK_WORDS } from './weeks';
import { BUILD_PAST, FIXED_RANGE, JUST_UP, KIN, SHORT_RUN } from './engine';
import { state } from './store';
import { appU } from './live';
import { UNDO_DAYS } from './storage';
import { AUTH, FB } from './providers';
import { halfLbl } from './effort';
import { whtrBands } from './stats';
import { CAL_OFFER, ODD_REPS, ODD_REPS_TIMES } from './worksets';
import { html } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { markup } from './view';
import { BIG_STEP_REPS } from './loadsteps';
import { ODD_ADDED_BEST, ODD_ADDED_BW, ODD_BEST, ODD_SESSION } from './oddloads';
import { CAL_WEEKS, RIR_USUAL_MIN } from './setread';
import { USUAL_SHARE } from './usual';

/* The muscles the Guide names, read from the tables that decide them, not typed in, so a muscle added to a table is
   never missing here. Those with a target in their table's order;
   the others in the muscles' order, the ones never a focus last. */
const musSaid = (m: string): string => String(ML[m]).toLowerCase();
const TARGETED_SAID = andList([...TARGETED].map(musSaid));
const TRACKED_SAID = andList([...MK.filter(m => !TARGETED.has(m) && !TRACK_ONLY.has(m)), ...TRACK_ONLY].map(musSaid));
const NO_FOCUS_SAID = andList([...TRACK_ONLY].map(musSaid));

/* The Guide's numbers, each the constant its rule applies (the numbers pass), so a changed rule changes what the Guide says. The profile's plans
   are Strength's, Both's and a first year's. */
const S = PROFILE_PLAN.strength,
  B = PROFILE_PLAN.both,
  F = PROFILE_PLAN.first;
/** The most one session may raise a load, as percents: in general, on a light isolation lift, and in a lift's first sessions. */
const CAP = pctOf(JUMP_CAP - 1),
  CAP_LIGHT = pctOf(JUMP_CAP_LIGHT - 1),
  CAP_EARLY = pctOf(JUMP_CAP_EARLY - 1);
/** The load under which an isolation lift takes the larger cap, in the unit on screen: in pounds, about it, to the nearest default step. */
const lightLift = (kg: boolean): string =>
  kg ? `${LIGHT_LIFT_KG} kg` : `about ${Math.round(LIGHT_LIFT_KG / LB / DEFAULT_STEP.lb) * DEFAULT_STEP.lb} lb`;
/** A default load step in the unit on screen. */
const stepWords = (st: Readonly<Record<'kg' | 'lb', number>>, kg: boolean): string =>
  kg ? `${st.kg} kg` : `${st.lb} lb`;
/** The weeks the radar can average besides its default. */
const OTHER_WKS = orList(REGION_WKS.map(([n]) => n).filter(n => n !== REGION_WK_DEFAULT));

/* The Guide: how Ironlog works and the rules behind its numbers, in
   one place, opened from the menu. Screens keep the number and the action;
   the reasoning lives here, so it is findable on a phone where nothing can
   be hovered. Each topic folds. Keep it in step with the code: the rules
   here are the ones suggest(), IDX() and shortPlan() apply. */
export function guideSheet(m: { open?: string | undefined }): TemplateResult {
  const off = state.settings.rirMode === 'off';
  const kg = appU() === 'kg';
  const inClaude = !!(window.claude && typeof window.claude.use === 'function');
  const accts = !inClaude && !!AUTH();
  const where = inClaude
    ? `<p><b>Your Log</b> is saved with your Claude account and in this browser.</p>`
    : accts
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
   <p><b>Take a Break</b>: <b>Deload</b> is ${shareWords(LIGHTER_SET_SHARE)} the sets (rounded up), about ${pctOf(LIGHT_SHARE)}% of the loads, ${LIGHT_RIR} or more reps in reserve, and nothing to beat; <b>Rest</b> is days off; <b>Injury</b> holds one area. Pick the days on the calendar, from any day (a past one too) for a day, a week, two, or to a day you tap; it ends by itself. A rest day plans nothing and is never missed: the week asks that much less, a cycle waits, and the streak skips a week of rest. A session on a deload day is a deload, even one marked after it was saved. A lift you still do at its usual load and reps, for as many sets, counts in full for that lift: its next target and its trend; a lift done lighter, or for fewer reps or sets, does not. A PR counts on any day. After ${DELOAD_ASK_WEEKS} straight weeks of training, none lighter or off, the card asks about a deload once (rule of thumb: lifters deload about every 5 to 6 weeks).</p>
   <p><b>Short on Time</b>: give your minutes. Sets come off down to ${SHORT_MIN_SETS} per exercise, then exercises not started drop out. Priority and lagging muscles, exercises you have started, and at least one exercise per muscle are kept longest. Done sets are never touched. Trimmed work does not count against trends. Undo puts it back.</p>
   <p><b>Minutes</b> (~75 min) are worked out from your sets, reps, and rest. Once you have finished ${PACE_MIN} sessions in the app in the last ${PACE_DAYS / WEEK_DAYS} weeks, they follow how long yours take against that estimate: the typical one of your newest ${PACE_N}, so one long day does not move it, and a clock left running is left out.</p>
   <p><b>Pick for Me</b> ranks your routine's days by what each muscle got in the last ${PICK_DAYS} days against your targets, how recently it was trained hard, injuries, and your cycle. Starting one moves your cycle on from there.</p>
   <p><b>Blank Session</b>: any exercises, not tied to a routine day, so your cycle stays put.</p>
   <p><b>Two Sessions in a Day</b> are kept in the order you started them, and a calendar day with two asks which to open. A lift done again the same day in the same rep range asks what it did earlier that day, with no step up; in another range, that range's rules apply. The next day's target comes from the better of the two.</p>
   <p><b>Weigh-In</b>: a card asks for your bodyweight every ${BW_EVERY_DEFAULT / WEEK_DAYS} weeks once you have weighed in or log bodyweight lifts (<b>Settings</b>, <b>Measurements</b>, <b>Weigh-In Reminder</b>: every week, 2 weeks, month, or off). Pull-ups, dips, and push-ups are read at your latest weigh-in.</p>
   <p><b>This Week</b> counts hard sets logged against hard sets planned; <b>Month</b> shows the calendar instead, and the title becomes <b>This Month</b>. The bar at the top of every tab is this week: filled is a day you lifted, a coloured outline is cardio only, a grey ring is a workout planned ahead, and with fixed weekdays a red ring is one missed and a plain day one done on another day. Tap an empty past day to log a workout for it. The calendar shows the workouts planned ahead the same way, for a year: tap one to see it on Today; a numbered cycle is counted on from where you are, one day at a time, and rest days planned ahead plan nothing and hold the cycle where it is. A rest day or a workout skipped reads as rest on the bar.</p>`
    ],
    [
      'log',
      'Logging a Session',
      `<p><b>Grey numbers are suggestions.</b> Tick a set to log it as shown, or type over the load or reps first. Nothing you type is ever changed by the app.</p>
   <p><b>Grey Reps</b>: what you did on that set last time, at today's weight. One set under the range among the others shows the bottom of the range. On a new weight, last time's reps were at the old one, so it shows the set above's reps or the bottom of the range. Lighter day or deload: the bottom of the range.</p>
   <p><b>Grey Loads</b> are the set above, or today's suggested load. To have loads typed in for you: <b>Settings</b>, <b>Rest Timer and Logging</b>, <b>Fill In Suggested Loads</b>.</p>
   <p><b>Auto-Mark</b> (<b>Settings</b>): a set ticks itself when you leave its reps field.</p>
   <p><b>A Missed Set</b>: type 0 reps and tick it (auto-mark ticks it too). It is kept and shown as missed, and counts toward no volume, PR, or estimate. The next target reads it as a set short of the range, so it never earns a step up, and as 0 reps, so the last target repeats. The next set's grey numbers come from the last set you completed.</p>
   <p><b>A Number Far Off</b> asks before the set is logged, <b>Log It</b> or <b>Fix It</b>: reps over ${ODD_REPS} and more than ${timesWord(ODD_REPS_TIMES)} the top of your range or your most ever, whichever is more, or a load more than ${timesWord(ODD_SESSION)}, or under ${shareWords(1 / ODD_SESSION)} of, the heaviest set you ticked today, or more than ${timesWord(ODD_BEST)} the heaviest you have logged on the exercise (rules of thumb, to catch a slipped digit or the other unit). On a bodyweight lift, so does added load of ${pctOf(ODD_ADDED_BW)}% or more of your bodyweight, or more than ${timesWord(ODD_ADDED_BEST)} the most you have added (rules of thumb too). So does a load under the empty bar, on any set of a lift on the full bar typed as the total (the bar in <b>Settings</b>, or the exercise's own).</p>
   <p><b>RIR</b>, reps in reserve: how many more reps you could have done. Tap a set's RIR box for 0 to ${RIR_CALL_TOP} (Settings can switch it to half reps or RPE; RPE ${effAt('rpe', 2)} is RIR 2). ${off ? 'RIR is off in <b>Settings</b>, so every working set counts as hard.' : `It is optional: a blank reads as your usual RIR on that lift once you have rated ${RIR_USUAL_MIN} of its sets in ${CAL_WEEKS} weeks, and until then as hard.`}</p>
   <p><b>RIR Check</b>: once you have rated your sets in ${CAL_OFFER.sessions} sessions, one machine or cable exercise may ask for one set to failure, to see how far your RIR calls are off. <b>Not Now</b>, or finishing without it, waits ${CAL_OFFER.weeks} weeks.</p>
   <p><b>Last</b>, beside each set, is what you did on that set last time at your working weight, from the session named above the sets; a top single or lighter sets stay in that line. <b>W and D</b>: tap a set's number once for a warm-up (kept, never analysed), twice for a drop set (counts ${shareWords(DROP_CREDIT)} a set of volume, never as a PR or target). <b>+ Drop</b> beside + Set adds one at about ${pctOf(DROP_START)}% once a set is done; warm-ups are in the exercise's ⋯ menu.</p>
   <p><b>Supersets</b>: an exercise's ⋯ menu, Superset with the next one (Finish then offers to keep it in your plan), or <b>Plan</b>'s <b>Superset with Next</b>. The rest timer waits until the partners are done, and session minutes leave out the rest between them.</p>
   <p><b>The Next Sets Adjust</b> after a set that was clearly off plan, on the sets whose load is still the app's (never one you typed). Up: ${CLEARLY_OFF} or more reps in reserve over your target with the reps in your range, or ${CLEARLY_OFF} or more reps past the top; on a first session back after a break, any set in your range that shows more strength. Down: ${CLEARLY_OFF} or more reps under both the range and what today asked for, without reserve to spare. The new load is what that set says you can do in the middle of the range (up) or at its bottom (down), with ${numWord(FATIGUE_RIR)} more rep in reserve, in real steps, at most ${CAP}% up past the loads you have done since a break (${CAP_LIGHT}% on light isolation lifts), and at least one step when a set was rated ${RIR_CALL_TOP} or more in reserve. On a first session back they aim for the bottom of the range with ${BACK_RIR} or more in reserve, never past the load from before the break. When no heavier load fits, the same load for more reps. A blank effort reads as your usual (on a first session back, as ${BACK_RIR} in reserve). Keep stays on your load. Not on a lighter day, a deload, a past workout, an injured area, an assisted lift, or a bodyweight lift never done with added load. <b>Settings</b>, <b>Rest Timer and Logging</b> turns it off.</p>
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
   <p><b>In short.</b> Your target comes from your last full session. Every set at the top of the range, or ${CLEARLY_OFF}+ reps in reserve over your target: more weight. Well short of the range: less. Anything else: same weight, more total reps. During a session, the next sets change only after a set that was clearly off (or, on a first session back after a break, one that shows more strength): ${CLEARLY_OFF} or more reps past the top, or ${CLEARLY_OFF} or more in reserve over your target with the reps in the range, heavier; ${CLEARLY_OFF} or more reps under the range and under what was asked, lighter; anything else, the same load, with last time's reps in grey. Loads show in grey, taken when you tick the set, or typed in for you with <b>Settings</b>, <b>Rest Timer and Logging</b>, <b>Fill In Suggested Loads</b>. A load you type is never changed. Every target on the session screen has an i beside it, Why this target, which gives the reason for that exact number and what makes the load go up next. The details follow.</p>
   <p><b>A target is not a record.</b> The target is what to beat in today's session, worked out from your last full session of that lift. A record is the best you have ever done: the heaviest set of a lift shows while you train it, and every record is under <b>Stats</b>, <b>Lifts</b>, All-time bests. A PR is the moment you set one, and it is announced as you log the set, on any day. Lifts you did before this app count the same way once they are in: <b>History</b>, <b>Log a Past Workout</b>.</p>
   <p>Each exercise progresses from its <strong>last full session in the rep range you plan for it that day</strong>, so the same lift on a heavy day and a light day progresses on each separately. A range not used within ${TREND_WEEKS} weeks of training before your latest session of the lift (time on a break of more than ${BACK_DAYS / WEEK_DAYS} weeks is not counted) starts from that latest session instead.</p>
   <p><b>Working Weight</b>: the weight you did the most sets with (the heavier on a tie), ignoring anything under ${pctOf(WORK_FLOOR)}% of your heaviest. One or two heavy top sets before back-off sets count for bests and PRs; targets, grey reps, and trends follow the back-off sets.</p>
   <p><b>Every Set at the Top of the Range</b>: add load, in whole steps of the exercise's load step, about ${pct1(JUMP_COMPOUND)}% of the load on compound lifts and ${pct1(JUMP_ISOLATION)}% on isolation lifts, at least one step. <b>Plan</b>, <b>Load Jump %</b> sets a different share for one exercise (0: one step every time). When one step is large for the load (it costs ${BIG_STEP_REPS} reps or more, as 5 lb on a 35 lb dumbbell does), on a range ${FIXED_RANGE} or more reps wide, you first build a few reps past the top at this load, up to ${shareWords(BUILD_PAST.share)} of the top of the range more (${numWord(BUILD_PAST.min)} at least), until your estimate says the new load allows the bottom of the range; then the load goes up. Past that, the load goes up anyway, with the reps your estimate allows there as the target. A fixed-rep plan (5 x 5, 3 x 3-5) goes up a step every time all its sets are done.</p>
   <p><b>Load Steps</b>, with none set on the exercise: ${stepWords(EQUIP_STEP.bar, kg)} on a barbell, a Smith machine, or a machine stack; ${stepWords(EQUIP_STEP.each, kg)} on a dumbbell; ${stepWords(DEFAULT_STEP, kg)} on anything else, including the help on an assisted machine and load added to a bodyweight lift (rules of thumb: the smallest jumps most gyms can load). Your gym, in <b>Settings</b>, and the exercise's own load step come first.</p>
   <p><b>Dumbbells and Kettlebells</b> step by what your rack has: with no load step set on the exercise, the step fits every load you logged on it (12, 14, and 16 kg is a rack in 2 kg steps; 12.5 and 15, one in 2.5).</p>
   <p><b>Otherwise</b>: the same load; beat last time's total reps over the same number of sets, a set past the top of the range counting as the top. One set under the range among the others shows the bottom of the range as its grey reps, so one bad set is not the next plan. A session clearly below your usual repeats the last target (One rule for every session, below); a second in a row is your usual, and then every set under the range at a load you did in it the time before asks for the bottom of the range in every set again.</p>
   <p><b>Well Past the Range</b> (every set ${CLEARLY_OFF} or more reps over the top, as after moving the range down): the load your estimated 1RM gives for the middle of the range, at most ${CAP}% more (${CAP_LIGHT}% on isolation lifts under ${lightLift(kg)}), in whole steps.</p>
   <p><b>Below the Range</b>: down, in whole steps, to what your estimate says fits the range. That is when every set is ${CLEARLY_OFF}+ reps short, you are short two sessions running at the same weight (or ${numWord(SHORT_RUN)} running, even with reps creeping up), or it is your first time in a range, as after an import. Not just after one step up while you are ${JUST_UP.short} or fewer reps short, and not while your reps at that load are rising. The rep target counts as many sets as the plan has. A single session clearly below your usual is not read this way: it repeats the last target, and a second in a row becomes your usual.</p>
   <p><b>Too Easy</b> (every top set logged ${CLEARLY_OFF} or more RIR above the target): the same estimate sets a heavier load, at most ${CAP}% more (${CAP_LIGHT}% on isolation lifts under ${lightLift(kg)}), and at least one step when every set was rated ${RIR_CALL_TOP} or more in reserve, where the estimate is only a floor.</p>
   <p><b>The First ${EARLY_SESSIONS} Sessions</b> of a lift, counted again after a break or a <b>New Machine or Gym</b>, find its load: there the most these two can add is ${CAP_EARLY}%, so a first guess well under what you can do moves up by what your reps and reps in reserve allow, not a step at a time. A set rated ${RIR_CALL_TOP} or more in reserve is read as ${E1_MAX_RIR}, so from such sets the load moves about a step a session: rate the reps left as closely as you can. For picking a load only, sets past ${E1_MAX_REPS} reps to failure are read with Epley up to ${FIT_MAX_RTF}, so a set of 25 still moves the load the right amount (never shown as a 1RM). A rule of thumb.</p>
   <p><b>The First Session of a Close Variation</b> (a hammer curl after DB curls, a front squat after back squats) starts from the related lift's last full session in the last ${KIN.days} days, when both use the same equipment, load, main muscle, and movement, with both arms or both legs at once. About ${pctOf(KIN.isolation)}% of its estimate (${pctOf(KIN.compound)}% on a compound lift), for the middle of the range with ${numWord(FATIGUE_RIR)} more rep in reserve, rounded down. Machines and cables start fresh, since two machines' numbers do not compare.</p>
   <p><b>Load Due</b> (on Today and <b>Stats</b>): your last ${numWord(DRIFT_N)} sessions of a lift in its range at the same load and at least the same reps, with the reps in reserve on its top set rising by 1 or more, so the load is getting easier (a rule of thumb). Not on a lift on a break today: the way back sets the load.</p>
   <p><b>At the Heaviest Load Available</b> (set on the exercise), or with a load step of 0: more reps, then harder reps.</p>
   <p><b>Assisted Machines</b>: less help is progress. <b>Timed Holds</b>: add seconds, then load. <b>Bodyweight Lifts and Holds Never Done with Added Load</b> (push-ups, pull-ups, a hanging leg raise, a plank): more reps or seconds, then harder ones or a little added load when you type it; the app never adds load you did not use.</p>
   <p><b>Back After More than ${BACK_DAYS / WEEK_DAYS} Weeks off a Lift</b>, up to ${awayWords(LONG_BREAK_DAYS)}: about ${pctOf(LIGHT_SHARE)}% of its last working weight, with ${BACK_RIR} or more reps in reserve (rule of thumb). The ${BACK_DAYS / WEEK_DAYS} weeks is a rule of thumb for where a break begins: strength falls the longer a lift is left. That first session back is the lift's new start: its trend and stall test start again from it, never drawn across the break. Until the lift is back at its load from before the break, each full session sets the next load: what its sets say fits your usual reps, never lower than the load you did and never past that load (rule of thumb). Back at it in fewer than your planned sets, the next session asks every set at it, for the fewest reps you did there. Then the usual rules. A Lighter day or a deload as the first session back sets no target, so the session after it is still back. A timed hold comes back the same way, at its load, holding about ${pctOf(LIGHT_SHARE)}% as long.</p>
   <p><b>Back After More than ${awayWords(LONG_BREAK_DAYS)} off a Lift</b>, it starts fresh, as a lift never done: pick a load for your first session back and the next is worked out from it, so nothing from before the break is asked of you (rule of thumb: after that long, the strength left varies too much to guess). Your records stay. All-time bests keeps the best you ever did and, beside it, your best since you came back; a set is a PR only when it beats every set you ever did, and the recap says when you beat your best since you came back.</p>
   <p><b>Your Gym</b> (Settings): the dumbbells, kettlebells, plates, and stack steps you have. Suggestions stay on them, and a weight you type for a dumbbell counts as the nearest one.</p>
   <p><b>Machine</b> (in a machine, cable or Smith machine lift's ⋯ menu during a session, or tap the machine's name on the card): the machines the lift was done on, by the names you give them, and <b>Add a Machine</b>; a lift's first workout lists the one you are on. ✎ names one, and keeps how you set it (seat, pins, handles); a name you gave on another lift is one tap. The lift's note sheet asks for the same two above the day's note, and the card then says them under the lift ("Machine: Hammer Strength · Seat 4"). A machine with no name shows the weight last done on it. Each machine keeps its own targets, PRs, bests, trend, and kg or lb, so a harder machine never reads as a lighter day and an easier one never makes a PR; pick one you used before and its numbers pick up where they were. On a machine or cable lift, tap the <b>lb</b> above its sets to say whether the machine it is on is loaded with a stack or plates; each machine keeps its own, and you type the total on it either way. A lift stays on the machine it was last done on until you pick another. Its sets and volume count as one exercise either way. Picked the wrong one? Edit the session in <b>History</b> and pick the right one there.</p>
   <p><b>New Machine or Gym</b> (in a free weight's ⋯ menu): the lift starts over from that session, as from a first one, so its loads there give no target, PR, or best. Earlier sessions stay in <b>History</b> and its chart. Tap it again before Finish to take it off. Use it only when the loads there don't compare: plates and dumbbells weigh the same at every gym.</p>
   <p><b>One rule for every session.</b> A session sets the lift's next target only at its usual load and reps for its usual sets. Its usual is the middle of that session and the ${numWord(USUAL_BEFORE)} before it in the range (not counting ones done lighter); its usual sets are never more than the plan asks, and in a session on a day of your routine they are the sets the plan gave the lift that day, once a session has done that many, so fewer sets than planned never become the usual there; a blank session saves, with each lift your routine plans, the sets of its day nearest to what you did, among the days that plan it in that session's rep range (the fewer on a tie), and is held to them the same way; in Freestyle (Today opens blank) it saves none, and your own sets lead. Each session keeps the plan it was done to, so a plan changed later never rereads the sessions before it; sessions saved before version 2.12 read their own sets. A set counts toward them when its load is within ${shareWords(1 - LIGHTER_LOAD)} of the session's working weight, or at the usual load (rule of thumb): a last set tried a step up, or sets lowered after a hard first one, still count, and a back-off set ${shareWords(1 - LIGHTER_LOAD)} or more lighter does not. Sets past the usual count are left out when a session is compared with its usual. With fewer sets, or reps clearly under the usual at no heavier load (more than ${pctOf(1 - USUAL_SHARE)}% by strength, a rule of thumb), the target repeats, and the session still counts for its trend and PRs; two such sessions in a row are the new usual, and the app follows, except that fewer sets than the plan asks stay short. A heavier load than the ${numWord(USUAL_BEFORE)} before is a step up, never short of the usual by its reps. A session done lighter sets no target and no trend. The same holds on a lighter day or in a deload: a lift done there at its usual load and reps is read as on any day, and its own sets were cut by the day, so they never become its usual.</p>
   <p><b>Last</b> is the most recent session of the lift in that day's rep range (the most recent of all when the range is new), labelled fewer sets, below usual, lighter, or deload when it was. When it did not set the target, the next target comes from the last full session, and the i beside the target names its date; grey reps come from that session too after one below usual or done lighter.</p>
   <p><b>A Deload</b>: ${shareWords(LIGHTER_SET_SHARE)} the sets (rounded up), about ${pctOf(LIGHT_SHARE)}% of the load the normal day would ask for (or of last time's, if lower), in whole steps down (never under the empty bar on a full-bar lift), the bottom of the range, ${LIGHT_RIR} or more reps in reserve. A week with ${LIGHTER_WEEK_WORDS}, stays out of the weekly volume average (a lift done there at its usual load with fewer sets than usual counts as done lighter for this, the sets cut on purpose), and so does a week with a rest day or a workout skipped; each lift done lighter stays out of its trend. On a lift's chart a session left out of its trend is a hollow point the line passes by, one held for an injury is ringed in red, and on the weekly charts a week left out is striped and named; all still count in what you lifted.</p>
   <p><b>Lighter Sessions You Did Not Mark</b> (an imported deload, say) are spotted from the numbers: a lift's heaviest weight at least ${pctOf(1 - LIGHTER_LOAD)}% under its previous ${numWord(LIGHTER_REF)} sessions and its strength at least ${pctOf(1 - LIGHTER_READING)}% under. Kept in <b>History</b>; like a deload, no target or trend. A session with half or more of its lifts done lighter, marked or read, is a lighter session, and a week with more than half its sessions lighter is left out of the weekly averages. Lighter sessions in a row against the same earlier sessions, ${numWord(NEW_LEVEL.sessions)} or more over ${NEW_LEVEL.days / WEEK_DAYS} weeks or more, are a new level, not a deload, and count again. Rules of thumb.</p>
   <p><b>An Exercise Stopped Early</b>, or cut by <b>Short on Time</b>, is read by the rule above: with fewer sets than usual it sets no target, and still counts toward its trend. Finish asks first when sets are left.</p>
   <p><b>Make It Lighter</b>, after a low check-in, changes only the exercises not started yet. What you already did at full effort still sets next time's target.</p>
   <p><b>An Injury</b> flagged on a muscle or a joint (knee, hip, shoulder, elbow, wrist) with <b>Take a Break</b> pauses targets for exercises that load it and caps their load at last time. Flagged for a week or two, the card asks after it how you are. Cleared, you pick: <b>Ease Back In</b> (the first session of each of those lifts ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}%) or <b>Pick Up Where I Left Off</b> (the targets from before).</p>
   <p><b>Changes Apply at Once</b>: a new load step, rep range, or heaviest load reaches the exercises in your session that you have not started yet.</p>`
    ],
    [
      'stats',
      'Volume and Stats',
      `<p><b>A Hard Set</b> is a working set at RIR ${HARD_RIR} or less${off ? ' (with RIR off, every working set)' : ''}. Helper muscles count ${shareWords(HELPER_CREDIT)} a set; which muscles are helpers on each lift is the library's own call, a rule of thumb. With Settings, Count ${halfLbl()} as half a set on, a working set past RIR ${HARD_RIR} counts ${shareWords(HALF_SET)} toward your weekly sets and targets, planned ones too (rule of thumb); estimates, PRs, recovery, and the per-workout flag still count hard sets only.</p>
   <p><b>Weekly Targets</b> are per muscle in <b>Settings</b>, <b>Weekly Set Targets</b>. ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} hard sets a week for major muscles is typical, not a ceiling. The muscles lifters train directly for size (${TARGETED_SAID}) have a target to start, since the dose-response studies measure such muscles. Every other muscle (${TRACKED_SAID}) is tracked only: counted and shown, with no target, until you give it one with <b>Set a Target</b> in <b>Weekly Set Targets</b> or name it a focus (any but ${NO_FOCUS_SAID}); then it counts everywhere a target counts. A target starting at 0 is met with no sets. A muscle is below target when its weekly average, to one decimal as shown, is under the minimum. On a routine run as a cycle, weeks can differ in which of its days fall in them (two days in turn, three times a week). A muscle under its minimum only because fewer of the days that train it fell in the weeks averaged reads <b>On Plan</b> when every session and set the cycle had due in those weeks was done and the plan reaches the target over the whole cycle. The radar on <b>Stats</b> measures each region against its minimum, so on or past the ring is on target. It averages your last ${REGION_WK_DEFAULT} full weeks, from the week after your first; the chips above it switch to ${OTHER_WKS} weeks, for the radar only. During the week, short of the minimum shows as under way, not below.</p>
   <p><b>Lagging Strength</b>: a muscle whose lifts are falling, or flat with one stalled (rule of thumb). No clear trend but a stalled lift: <b>A Lift Stalled</b>. All lifts within day-to-day noise: <b>Unclear</b>, never 0%.</p>
   <p><b>Your Target and the Usual Range</b>: picking a ready-made routine sets your minimums to what it plans, so Stats measures you against your plan. <b>Plan</b>, <b>Weekly Volume</b> names the muscles that plan puts under the usual range.</p>
   <p><b>Planned Sets</b> count the same way: a set planned at RIR ${HARD_RIR + 1} or more is not a planned hard set, and in a deload week the target is halved.</p>
   <p><b>More than ${SESSION_CAP} Sets</b> for one muscle in one workout are flagged: one early study saw no extra growth past that (rule of thumb).</p>
   <p><b>Three different numbers.</b> The <strong>suggested</strong> load and reps (grey in a session) are today's target, from your last full session by the rules above. The <b>Estimated 1RM</b> (best estimate) is what one all-out rep would be. It comes from a set's load and reps to failure: Brzycki up to ${BRZYCKI_TOP} reps, Epley at ${BRZYCKI_TOP + 1} to ${E1_MAX_REPS}, and no estimate above ${E1_MAX_REPS} reps or above RIR ${E1_MAX_RIR}. It is a gauge of strength that varies ${DAY_SWING_PCT[0]} to ${DAY_SWING_PCT[1]}% day to day, never a load to try. It is shown for compound lifts only; isolation lifts show their best set.</p>
   <p><b>Trends</b> read each session's working sets the same way, averaged, up to ${TREND_MAX_RTF} reps to failure (so high-rep work has a trend too, never shown as a 1RM). RIR is used in a trend only when it is rated on ${pctOf(RIR_TREND.share)}% or more of the lift's sets; otherwise loads and reps alone, so tapping RIR on some days and not others cannot bend it. The ${TREND_WEEKS} weeks are counted back from the lift's own last session, and a trend needs ${TREND_MIN.sessions} sessions spread over ${TREND_MIN.days / WEEK_DAYS} weeks or more (and, on a bodyweight lift, a weigh-in, since it is read at your bodyweight); it says how many weeks it covers. A muscle's trend counts a lift once it has ${MUSCLE_TREND_MIN.sessions} sessions over ${MUSCLE_TREND_MIN.days / WEEK_DAYS} weeks or more, and says the weeks too. A trend shows how many sessions it rests on and its weekly rate with the range an 80% interval allows (about +1.5% a week, likely +1.2% to +1.8%). <b>Weight Lifted</b> is load times reps; it falls when the load goes up and reps come down, so it is shown as a number, not as progress.</p>
   <p><b>A Lift on Stats</b> says its change in what was lifted: the change in its estimated 1RM on a compound lift you load as a total (a barbell, a plate-loaded machine), the top set at each end on anything else. A number shows only when it points the same way as the trend. The percentages are behind its i. <b>Next Session</b> is the target its next workout will show; there are no predictions of where a lift will be.</p>
   <p><b>Goals</b>: on <b>Stats</b>, <b>Lifts</b>, <b>Set a Goal</b> for a lift as a load for a number of reps (100 x 5). It is reached when a working set matches it, that load or more for those reps or more. Until then it shows how close your best estimate from the last ${BEST_WEEKS} weeks is to what the goal takes done to failure, and, on a compound lift you load as a total, about how much load is left for those reps. It gives no date: your session targets are the steps toward it. On a bodyweight lift the load is the added load.</p>
   <p><b>PRs</b>: a <b>Weight PR</b> is more weight than any earlier set of the lift (less help on an assisted one); a <b>Best Estimate</b> beats every earlier estimate of the lift; a <b>Best for Its Reps</b> beats the earlier best in the same band of reps to failure (${BAND_RANGES.join(', ')}); a <b>Rep PR</b> is more reps at a load than ever before, counted only when the set is at least ${pctOf(REP_PR_SHARE)}% as strong as your strongest before it (a rule of thumb: 40 x 10 after 95 x 5 is not a PR). A set that is more than one shows the first of these. A load in the other unit, after a change of units or gyms, is read as the earlier load it stands for when it is the nearest load over it on its own spacing (a rule of thumb: 155 lb after 70 kg, which is 154.3 lb, is not a weight PR; 157.5 lb is). PRs count on any day, a lighter day, a deload, and an exercise made lighter included, and are announced as you log the set. Only a set stronger than every earlier one (this workout's sets included) is announced and counted: a higher estimate, or, past ${E1_MAX_REPS} reps to failure where the estimate stops, more reps at a load (on a lift with no estimate, or a bodyweight lift before any weigh-in, any of them). A heavier set that is not stronger is named in the recap as heaviest yet. Counting them all made each load step a PR. On a bodyweight lift, PRs, estimates, trends, and charts are all read at your latest weigh-in for every session, so progress is more reps or more added load, never a change on the scale. Weight lifted uses each day's weigh-in, the work actually done. With no weigh-in they count only the weight you add. Estimates and trends wait for one.</p>
   <p><b>Moving</b>: up ${GROW_PCT}% or more with a trend clearly above zero. <b>Falling</b>: down ${GROW_PCT}% or more with a trend clearly below zero, in each rep range you train it in; a lift on a heavy day and a light day falls only when it falls in both, and its line says which range is down. <b>Stalled</b>: flat or falling over the last ${STALL.sessions} sessions (by the middle of the changes between every pair of them, so one good or bad day does not decide it) in each rep range you train it in, or ${STALL.days / WEEK_DAYS} weeks if that covers more (at least ${STALL.min} sessions); a lift on a heavy day and a light day is stalled only when it is stalled in both. With no PR in the last ${STALL.noProgress} of them, nor, in a session of that range done lighter since the third-last, a set stronger than any before it, the load no heavier than at the start of that stretch, and no more reps at that load than any session before it in the stretch, and only while you still train the lift (outside Freestyle, one taken out of your routine is no longer read) and no injury it loads is flagged (the app holds its load then). A session with sets skipped is left out, since its target repeated. Adding load and dropping reps for a while, or adding reps to later sets, as double progression does, is not a stall. A deload is suggested when ${FATIGUE_STALLS} or more main lifts (compound lifts with an estimate) stall together in a week that is not Progressing, and not within ${DELOAD_GAP_DAYS / WEEK_DAYS} weeks of a lighter week (more than half its sessions done lighter, counted once it ends or from the second, or a deload begun mid-week, once its last two or more deload sessions were done lighter), a rest week, or a week with nothing trained in it, a week marked as a deload included; isolation and core lifts are listed but not counted for it.</p>
   <p><b>The Week's Word</b> opens Stats and heads Today's Coach: <b>Progressing</b> while the lifts rising outnumber those stalled and falling together, <b>Regressing</b> while more are falling than rising, <b>Mixed</b> when as many rise as fall and none is stalled, and <b>Stalled</b> otherwise. Only the lifts you train now count; one skipped, on a break, taken out of your routine, or too new for a trend counts for none. No word in a rest or deload week.</p>
   <p><b>Weekly Averages</b> use the weeks you trained of the last ${AVG_WEEKS}, starting the week after your first, or after your first back from over ${BACK_DAYS / WEEK_DAYS} weeks off (${FIRST_WEEK_REASON}). Weeks before that break are not counted as missed. A lighter week (${LIGHTER_WEEK_WORDS}) or a rest week is swapped for an earlier one. A week with no training is left out rather than counted as zero, and when ${MISSED_WEEKS_SAID} or more of the ${AVG_WEEKS} were missed the Coach says so first.</p>
   <p><b>Consistency</b>: weeks with at least as many sessions as the routine you trained that week planned (one session, when <b>Today Starts With</b> a blank session). Each session records what its routine planned then, so changing or deleting the routine later does not rescore its weeks; sessions from before that record began read the routine as it is now. A cycle that is not a week long plans the whole number of sessions under its rate: every other day is 3.5 a week, so 3, for the streak, adherence, and This week alike. Rest weeks are skipped.</p>
   <p><b>Bodyweight</b> trends use ${WEEK_DAYS}-day averages. <b>Waist to Height</b>: ${whtrBands(String)}.</p>`
    ],
    [
      'plan',
      'Plan and Your Own Exercises',
      `<p>A routine has days, and each exercise has sets, a rep range, a target RIR, rest, and a load step. The <b>Target RIR</b> is ${DEFAULT_PLAN.rir} unless you change it, a rule of thumb: muscle growth improves as sets end closer to failure, but going all the way to failure grew muscle no more than stopping 1 to 2 reps short and costs more fatigue. Some lifts in the ready-made routines use 0 or 2. A <b>Numbered Cycle</b> runs Day 1, 2, 3 in order, so a missed day waits; <b>Fixed Weekdays</b> pin each day to a weekday.</p>
   <p><b>Your Own Exercise</b>: <b>Plan</b>, <b>Exercise Library</b>, <b>New Exercise</b>, or <b>+ New Exercise</b> when adding one. Set the primary and helper muscles, the equipment, what the number you type means (per dumbbell, total, per side, or stack), bodyweight or assisted, one side at a time, timed, Movement (compound or isolation), the load step, and the heaviest load available. Every number above uses them.</p>
   <p><b>Your Training</b> (Settings, and the routine picker on a first run) is optional. Strength starts new barbell, Smith, and machine compounds at ${S.repMin} to ${S.repMax} reps, ${S.rir} in reserve, ${S.rest / MINUTE_S} minutes' rest: heavier loads gave more strength for similar growth, and 3 minutes' rest beat 1. Both starts them at ${B.repMin} to ${B.repMax}; that and the ${B.rir} in reserve are rules of thumb. Under 1 year, whatever the goal, new exercises start at ${F.repMin} to ${F.repMax} reps; compounds stop ${F.rirCompound} reps short and isolation lifts ${F.rirIsolation}, a rule of thumb. Size keeps the defaults. Your routine changes only when you tap Apply, which raises rest but never turns a timer of 0 on; under 1 year it raises reps in reserve and keeps your ranges. <b>Focus Muscles</b>, up to ${numWord(FOCUS_MAX)}, get weekly targets about ${pctOf(FOCUS_UP - 1)}% higher and the others drop to maintenance, ${shareWords(MAINT_SHARE)} of the usual minimum; ${pctOf(FOCUS_UP - 1)}% is a rule of thumb, and targets you typed stay. With Strength, <b>Pick for Me</b> favours a heavy compound that is stalled or within ${pctOf(1 - STR_NEAR)}% of your best, rested, and not done for ${STR_REST} days (both numbers rules of thumb). <b>Days a Week</b> marks the ready-made routines that fit; every other day fits 3 or 4.</p>
   <p>Drag ⠿ to reorder exercises or move them between days, and to reorder days.</p>`
    ],
    [
      'sections',
      'Sections',
      `<p>Tap a section's title to fold or open it. Drag its ⠿ to move it; the order is kept. Each time the app opens, every section starts folded, except Sessions on <b>History</b>.</p>
   <p><b>More Sections</b>: when a tab has sections hidden, its bottom lists them; tap one to add it. The menu at the top right has Show, hide, or reorder sections. Settings, Layout shows or hides any section (nothing stops being tracked), and <b>Default Layout</b> goes back to how a new install starts.</p>
   <p><b>Your Settings</b>: <b>Settings</b> has <b>Your Training</b> (goal, days, minutes, and focus), your gym's weights, the rest timer, auto-mark, RIR, units, theme, style, and accent, weekly set targets, and priority muscles. Appearance's Style is Standard or Sunset Coast, a neon night by the sea in Dark and a beach morning in Light; it brings its own colours, so the accent waits until Standard is back.</p>
   <p><b>kg or lb on One Lift</b>: when a lift's equipment is marked in the other unit, tap the lb or kg under its name in a workout and pick its unit. The lift keeps that unit and is on that unit's own weights, whatever the unit in <b>Settings</b> or <b>Your Gym</b>'s. Its loads, targets, steps, and charts follow it; a load already typed keeps the unit it was typed in. The unit beside a weigh-in field does the same for your scale. Totals that add lifts together stay in the unit in <b>Settings</b>, and every set shows as it was typed, in the unit it was typed in.</p>`
    ],
    [
      'data',
      'Your Data',
      `${where}
   <p><b>Deleted</b> sessions, cardio, and routines wait in <b>History</b>, <b>Recently Deleted</b>: the ${TRASH_MAX} most recent, for ${TRASH_DAYS} days, or until you delete them for good there. When one session was edited on two devices in ways that cannot be joined, the other copy waits there too, until you restore it or delete it. A ready-made routine removed unchanged is not kept, since <b>New from a Template</b> adds it again. Undo in <b>Settings</b> takes back the changes that offered Undo, one at a time, newest first, for ${UNDO_DAYS} days, and names each one before you tap it; after <b>Erase Everything</b>, the first page offers it.</p>
   <p><b>Import Workouts</b> reads notes, a spreadsheet, or an export from another app; you check everything before it is saved. On a first run, an import whose workouts repeat (most of them ${timesWord(IMPORT_REPEATS)} or more in its last ${IMPORT_WEEKS} weeks) also makes your routine; otherwise you pick the closest ready-made one. Its days come from the workouts' names (or from the lifts in them when the names are all alike) and keep each day's latest sets and rep range. Your weekly targets then fit that routine.</p>
   ${window.IRONLOG_APP ? '<p><b>Updates</b>: when "Update ready" shows, tap Update.</p>' : ''}
   ${report}`
    ],
    /* The studies behind the app's numbers, in one place (V 2026-11-08: tips say "rule of thumb" and the
       references live in the Guide). docs/EVIDENCE.md has each in full and every rule of thumb beside them. */
    [
      'sources',
      'Sources',
      `<p>Numbers come from these studies. Anything else the app calls a rule of thumb.</p>
   <p><b>Loads and Rep Ranges</b>: ACSM 2009; Schoenfeld 2017 (heavier loads, more strength, similar growth). <b>Rest</b>: Schoenfeld 2016 (3 minutes beat 1); Singer 2024 (no difference found past 90 seconds).</p>
   <p><b>Effort</b>: Robinson 2024 and Refalo 2023 (growth rises as sets end closer to failure; a hard set is one within ${HARD_RIR} reps of it, a rule of thumb); Refalo 2024 (going to failure adds little); Halperin 2022 (estimates and effort calls at higher reps).</p>
   <p><b>Weekly Sets</b>: Pelland 2025 and Currier 2026, the 2026 ACSM position stand (${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} hard sets a week is typical for a major muscle); Pelland 2025 (helper muscles count half). Remmert 2025, a preprint (no extra growth past about 11 sets in one workout). <b>Maintenance</b>: Bickel 2011 and Spiering 2021 (size and strength held on a third of the volume).</p>
   <p><b>Breaks</b>: Bosquet 2013 (strength falls the longer a lift is left). <b>Blocks</b>: Rogerson 2024 (a survey of 246 strength and physique athletes: a lighter week about every 5.6 weeks, so a block on <b>Stats</b> runs 6 weeks unless you pick another length). <b>Day-to-Day Swings</b>: Sigvaldsen 2023 (estimated strength varies 2 to 8%).</p>
   <p><b>One-Rep Max</b>: Brzycki 1993, Epley 1985; Nuzzo 2024 (estimates spread too far past ${E1_MAX_REPS} reps, so none is made there). <b>Push-Ups</b>: Ebben 2011 (about 64% of bodyweight). <b>Long-Length Lifts</b>: Maeo 2021 (seated over lying leg curls), Maeo 2023 (overhead over pushdown triceps work), Kinoshita 2023 (standing over seated calf raises). <b>Waist to Height</b>: NICE 2022.</p>`
    ]
  ];
  const open = m.open || '';
  return html`<div class="sheet guide" role="dialog" aria-modal="true" aria-labelledby="guideH"><div class="sheet-h"><h3 id="guideH">Guide</h3><button class="ib" aria-label="Close" data-act="mClose">✕</button></div>
  ${T.map(([k, t, b]) => html`<details class="gsec" data-g=${k} ?open=${open === k}><summary>${t}</summary><div class="gbody">${markup(b)}</div></details>`)}</div>`;
}
