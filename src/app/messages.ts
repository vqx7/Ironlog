/* Every message the app raises under the top bar, declared once (master plan, Change 7; V's items 2, 9, 22,
   77): its words, whose it is, when it is raised, whether it offers Undo and how long it stays. A message is raised
   only through this table: the screens by toast.ts's say, sayWith and sayOnce, storage and sync by fx's, and
   tests/hygiene.js refuses a toast raised any other way. Whose it is sets when it shows (toast.ts): an answer to the
   lifter's tap shows at once and joins what the same tap said; news about the log is never lost and never shows over a
   sheet; a note the app says once waits for a calm moment; a PR is drawn in gold. The words follow docs/GLOSSARY.md, and
   tests/wording.js reads every one, a value-taking message through its example, so no message escapes the rules. */

import { APP_NAME } from './config';
import { count, today } from './util';
import { fmtDateFrom } from './format';

/** Whose a message is: an answer to the lifter's tap, news about the log from storage or sync, a note the app says
    once at a calm moment, or a PR just set. */
type MsgBy = 'tap' | 'news' | 'note' | 'pr';

/** One message: whose it is, when it is raised, its words from its values, an example of them (read by
    tests/wording.js), whether it offers Undo, and how long it stays when longer than the toast gives it. */
export interface Msg<V> {
  readonly by: MsgBy;
  readonly when: string;
  readonly words: (v: V) => string;
  readonly eg: V;
  readonly undo?: boolean;
  readonly ms?: number;
}

/** How long some messages stay, in milliseconds, past the toast's own times (toast.ts): a PR, and the longer ones
    given the time to be read to the end (a convention, docs/EVIDENCE.md). */
const STAY_MS = { pr: 4200, six: 6000, seven: 7000, eight: 8000, nine: 9000 } as const;

/** What a message besides its words may say: Undo, and how long it stays. */
interface Opts {
  readonly undo?: boolean;
  readonly ms?: number;
}
/** A message of fixed words. */
const fixed = (by: MsgBy, words: string, when: string, o: Opts = {}): Msg<void> => ({
  by,
  when,
  words: () => words,
  eg: undefined,
  ...o
});
/** A message whose words take values, with an example of them. */
const valued = <V>(by: MsgBy, words: (v: V) => string, eg: NoInfer<V>, when: string, o: Opts = {}): Msg<V> => ({
  by,
  when,
  words,
  eg,
  ...o
});

const TABLE = {
  // ---- The account.
  emailConfirmed: fixed(
    'tap',
    'Email confirmed. You are signed in.',
    'an email confirmed, once saving to the account has begun'
  ),
  signedInSaving: fixed('tap', 'Signed in. Saving your log to your account.', 'a sign-in, once saving has begun'),
  accountCreated: fixed('tap', 'Account created. Saving your log to it.', 'an account created and signed in'),
  signedInHere: fixed(
    'tap',
    'Signed in here. Saving your log to your account.',
    'a sign-in with a code from the email'
  ),
  passwordChanged: fixed('tap', 'Password changed', 'a new password saved'),
  stillNotSaving: fixed(
    'tap',
    'Still not saving. Check your connection or sign in again.',
    'Try Again while the account cannot be reached'
  ),
  emailResent: fixed('tap', 'A new email is on its way. Use its code.', 'Send Again on Check Your Email'),
  accountDeleting: fixed('tap', 'Deleting your account', 'Delete My Account confirmed'),
  accountNotDeleted: valued(
    'tap',
    (v: { said: string | null }) => v.said || 'Could not delete the account. Try again.',
    { said: null },
    'Delete My Account refused; the account service words its reason'
  ),
  accountDeleted: fixed('tap', 'Account deleted. Your log stays on this phone.', 'Delete My Account done'),
  notSignedOut: valued(
    'tap',
    (v: { said: string | null }) => v.said || 'Could not sign out',
    { said: null },
    'Sign Out refused; the account service words its reason'
  ),
  signedOutLate: fixed(
    'tap',
    'Signed out. A change had not reached your account, so your log stays here.',
    'Sign Out and remove the log, with a change not yet saved'
  ),
  signedOutRemoved: fixed('tap', 'Signed out', 'Sign Out and remove the log from this phone'),
  signedOutKept: fixed('tap', 'Signed out. A copy stays on this phone.', 'Sign Out, keeping the log on this phone'),
  signInAgain: fixed(
    'news',
    'Sign-in expired. Sign in again to keep saving. Your log stays on this phone.',
    "the account refuses this phone's sign-in",
    { ms: STAY_MS.eight }
  ),
  accountGone: fixed(
    'news',
    'This account no longer exists. Your log stays on this phone.',
    'the account was deleted on another device',
    {
      ms: STAY_MS.eight
    }
  ),
  demoNeverSaved: fixed(
    'news',
    'Demo data cleared. It never goes into an account.',
    'a sign-in on a phone holding demo data'
  ),
  logJoined: fixed(
    'news',
    "Your account now holds this phone's log too",
    "a first sign-in joins the log on this phone to the account's"
  ),
  noRoomOther: fixed(
    'news',
    'No room on this phone for the other log. Back up to a file first.',
    'switching accounts with no room to keep the other log'
  ),
  accountNotSaved: fixed(
    'news',
    "Could not save this account's log here. Nothing changed.",
    'switching accounts when this phone cannot save'
  ),
  workoutStaysOpen: fixed(
    'news',
    "This phone's workout stays open. The account's is saved in **History**.",
    'switching accounts with a workout open on each'
  ),
  notSaving: valued(
    'news',
    (v: { said: string }) => v.said,
    { said: 'Not saving' },
    "the phone stops saving; the menu button's own words for it (storage.ts saveStateNow)"
  ),

  // ---- Backups, export, the profile photo and install.
  backupSaved: fixed('tap', 'Backup saved', 'Back Up to a File, the file saved'),
  csvSaved: fixed('tap', 'Spreadsheet saved', 'Save as a Spreadsheet, the file saved'),
  saveCancelled: fixed('tap', 'Save cancelled', 'the save sheet closed without saving'),
  backupRecorded: fixed('tap', 'Backup recorded', 'a backup shared to another app'),
  noSessionsToExport: fixed('tap', 'No workouts to save yet', 'Save as a Spreadsheet with nothing logged'),
  photoRefused: valued(
    'tap',
    (v: { why: string }) => v.why,
    { why: 'That photo could not be read' },
    'a profile photo that cannot be used; the photo code words why'
  ),
  photoAdded: fixed('tap', 'Photo added', 'a profile photo picked'),
  photoNotPrepared: fixed('tap', 'This phone could not prepare the photo.', 'a profile photo the phone cannot redraw'),
  photoRemoved: fixed('tap', 'Photo removed', 'Remove Photo'),
  installing: fixed('tap', `Installing ${APP_NAME}. Open it from your home screen.`, 'Install accepted'),
  sectionShown: valued(
    'tap',
    (v: { label: string }) => `${v.label} added. Hide it again in **Edit Sections**.`,
    { label: 'Body' },
    'a hidden section shown again'
  ),
  rirOn: fixed(
    'tap',
    '**Reps in Reserve** on: rate a set in its **RIR** box',
    'Reps in Reserve turned on from a workout',
    { undo: true }
  ),
  rirOff: fixed(
    'tap',
    '**Reps in Reserve** off: every working set counts',
    'Reps in Reserve turned off from a workout',
    { undo: true }
  ),

  nothingToUndo: fixed('tap', 'Nothing left to undo', 'Undo with no step left'),
  undoAfterWorkout: fixed(
    'tap',
    'Complete or discard the open workout, then **Undo**.',
    'Undo of a step that needs the open workout closed first'
  ),
  undoFailed: fixed('tap', 'Could not undo that', 'Undo that could not be done'),
  undoStale: fixed(
    'tap',
    'Nothing to undo: that change was undone or edited since.',
    'Undo of a change already reversed or edited'
  ),
  undone: fixed('tap', 'Undone', 'Undo done'),
  undoneOf: valued(
    'tap',
    (v: { said: string }) => `Undone: ${v.said}`,
    { said: 'Goal set: 225 lb × 5' },
    'Undo done, naming what it took back'
  ),
  copied: fixed('tap', 'Copied', 'Copy'),
  copyByHand: fixed('tap', 'Select the text and copy it manually', 'Copy refused by the browser'),

  // ---- Take a Break.
  injuryFlagged: valued(
    'tap',
    (v: { area: string }) => `Injury added: ${v.area}`,
    { area: 'Lower back' },
    'an injury set',
    {
      undo: true
    }
  ),
  breakSet: valued(
    'tap',
    (v: { kind: 'deload' | 'rest'; dates: string }) => `${v.kind === 'rest' ? 'Rest' : 'Deload'}, ${v.dates}`,
    { kind: 'deload', dates: 'Mon Nov 9 to Sun Nov 15' },
    'a deload or rest set',
    { undo: true }
  ),
  restedThen: valued(
    'tap',
    (v: { from: string; to: string }) => `Marked as rest, ${v.from} to ${v.to}. Nothing counts as missed.`,
    { from: 'Dec 22', to: 'Jan 26' },
    'the weeks since the last workout marked as rest, from Today',
    { undo: true }
  ),
  breakEnded: valued(
    'tap',
    (v: { kind: 'deload' | 'rest'; how: 'end' | 'remove' }) =>
      `${v.kind === 'rest' ? 'Rest' : 'Deload'} ${v.how === 'end' ? 'ended' : 'removed'}`,
    { kind: 'rest', how: 'end' },
    'a deload or rest ended or removed',
    { undo: true }
  ),
  injuryCleared: valued(
    'tap',
    (v: { area: string; ease: boolean }) => `${v.area} cleared${v.ease ? ': easing back in' : ''}`,
    { area: 'Lower back', ease: true },
    'an injury cleared',
    { undo: true }
  ),
  daySkipped: valued(
    'tap',
    (v: { name: string; on: string | null; next: string | null }) =>
      `${v.name}${v.on ? ` on ${v.on}` : ''} skipped.${v.next ? ` Next: ${v.next}.` : ''}`,
    { name: 'Push', on: null, next: 'Pull' },
    'Skip on a planned day',
    { undo: true }
  ),

  // ---- A lift's sheet: machines, loads, goals, steps, cardio.
  machinePicked: valued(
    'tap',
    (v: { lift: string; said: string }) => `${v.lift}: ${v.said}`,
    { lift: 'Leg Press', said: 'Hammer Strength' },
    'a machine picked for a lift',
    { undo: true }
  ),
  machineNew: valued(
    'tap',
    (v: { lift: string; gear: 'machine' | 'equipment' }) => `${v.lift}: new ${v.gear}`,
    { lift: 'Leg Press', gear: 'machine' },
    'Add a Machine or Add Equipment, left unnamed',
    { undo: true }
  ),
  machineNamed: valued(
    'tap',
    (v: { name: string }) => `Named ${v.name}`,
    { name: 'Hammer Strength' },
    'a machine named',
    { undo: true }
  ),
  machineMachineNamed: valued(
    'tap',
    (v: { name: string }) => `Machine: ${v.name}`,
    { name: 'Hammer Strength' },
    'a machine named from the workout',
    { undo: true }
  ),
  machinesJoined: valued(
    'tap',
    (v: { name: string | null; gear: 'machine' | 'equipment'; n: number }) =>
      `Joined: ${v.name ?? `this ${v.gear}`} has ${v.n} workout${v.n === 1 ? '' : 's'}`,
    { name: 'Hammer Strength', gear: 'machine', n: 12 },
    "two of a lift's machines said to be one",
    { undo: true }
  ),
  machinesApart: fixed('tap', 'Separated: each has its own history again', 'machines joined before, taken apart', {
    undo: true
  }),
  machineNameOff: fixed('tap', 'Machine name taken off', "a machine's name cleared", { undo: true }),
  setupSaved: fixed('tap', 'Setup saved', "a machine's setup saved", { undo: true }),
  setupOff: fixed('tap', 'Setup taken off', "a machine's setup cleared", { undo: true }),
  liftUnit: valued(
    'tap',
    (v: { lift: string; unit: string }) => `${v.lift} in ${v.unit}`,
    { lift: 'Bench Press', unit: 'kg' },
    "a lift's unit changed",
    { undo: true }
  ),
  liftLoading: valued(
    'tap',
    (v: { lift: string; plates: boolean }) => `${v.lift} on ${v.plates ? 'plates' : 'a stack'}`,
    { lift: 'Leg Press', plates: true },
    'a machine set to plates or a stack',
    { undo: true }
  ),
  backedOff: valued(
    'tap',
    (v: { lift: string }) => `${v.lift} is about 10% lighter today`,
    { lift: 'Bench Press' },
    'a lift with no gain, or one going down, taken down by Back Off',
    { undo: true }
  ),
  calibrated: valued(
    'tap',
    (v: { left: number; called: number }) =>
      `${v.left} rep${v.left === 1 ? ' was' : 's were'} left where you called ${v.called}. ${v.left > v.called ? 'Your sets are easier than you log.' : v.left < v.called ? 'You were closer to failure than you thought.' : 'Spot on.'}`,
    { left: 3, called: 2 },
    'a calibration set logged',
    { ms: STAY_MS.seven }
  ),
  planMaxOver: fixed('tap', 'Enter a training max over 0, or leave it blank', 'a training max typed that is no load'),
  planMaxSet: valued(
    'tap',
    (v: { lift: string; load: string }) => `Training max for ${v.lift}: ${v.load}`,
    { lift: 'Back Squat', load: '305 lb' },
    'a training max typed, or a higher one taken',
    { undo: true }
  ),
  planMaxNone: valued(
    'tap',
    (v: { lift: string }) => `No training max for ${v.lift}: your next workout finds it`,
    { lift: 'Back Squat' },
    'a training max cleared',
    { undo: true }
  ),
  goalRepsRange: valued(
    'tap',
    (v: { most: number }) => `Reps from 1 to ${v.most}`,
    { most: 30 },
    'a goal given reps out of range'
  ),
  enterLoad: fixed('tap', 'Enter a load', 'a goal saved with no load'),
  loadZeroOrMore: fixed('tap', 'Enter a load of 0 or more', 'a goal given a load below 0'),
  goalSet: valued('tap', (v: { goal: string }) => `Goal set: ${v.goal}`, { goal: '225 lb × 5' }, 'a goal saved', {
    undo: true
  }),
  goalSetDone: valued(
    'tap',
    (v: { goal: string; date: string }) => `Goal set: ${v.goal}. Already done ${v.date}`,
    { goal: '225 lb × 5', date: 'May 11' },
    'a goal saved that a set had matched before',
    { undo: true }
  ),
  goalRemoved: fixed('tap', 'Goal removed', 'a goal removed', { undo: true }),
  enterMinutes: fixed('tap', 'Enter the minutes', 'Log Cardio with no minutes'),
  cardioLogged: fixed('tap', 'Cardio logged', 'Log Cardio saved'),
  setsFilledDone: valued(
    'tap',
    (v: { n: number; added: number }) =>
      `${count(v.n, 'set')} ${v.added === v.n ? 'added' : 'filled'} and marked done${v.added && v.added < v.n ? `, ${v.added} of them added` : ''}`,
    { n: 3, added: 1 },
    'sets typed for a lift',
    { undo: true }
  ),

  sectionHidden: valued(
    'tap',
    (v: { section: string }) => `**${v.section}** is hidden. Switch it on here.`,
    { section: 'Records' },
    'a tap that leads to a section put away'
  ),

  // ---- The picker: adding, swapping and making exercises.
  addedToDay: valued(
    'tap',
    (v: { lift: string; day: string }) => `${v.lift} added to ${v.day}`,
    { lift: 'Pull-Up', day: 'Upper' },
    'an exercise added to a plan day',
    { undo: true }
  ),
  setsToDay: valued(
    'tap',
    (v: { sets: string; lift: string; day: string }) => `${v.sets} added to ${v.lift}, ${v.day}`,
    { sets: '2 sets', lift: 'Leg Curl', day: 'Lower' },
    "the coach's sets added to a lift of the plan",
    { undo: true }
  ),
  changeLater: valued(
    'tap',
    (v: { weeks: number }) => `Not now. It asks again in ${v.weeks} weeks.`,
    { weeks: 4 },
    "the coach's change put off"
  ),
  moreSets: valued(
    'tap',
    (v: { lift: string; n: number }) => `${count(v.n, 'more set', 'more sets')} of ${v.lift}`,
    { lift: 'Bench Press', n: 2 },
    'an exercise added that the workout already holds',
    { undo: true }
  ),
  setsMoved: valued(
    'tap',
    (v: { lift: string }) => `Your sets are on ${v.lift} now`,
    { lift: 'Incline Press' },
    'a swap that moves the sets done',
    { undo: true }
  ),
  swapJoined: valued(
    'tap',
    (v: { lift: string; was: string }) => `The sets left move to ${v.lift}. Sets done stay on ${v.was}.`,
    { lift: 'Incline Press', was: 'Bench Press' },
    'a swap to an exercise below, with sets done',
    { undo: true }
  ),
  swapTogether: valued(
    'tap',
    (v: { lift: string }) => `Swapped to ${v.lift}: its sets are together now`,
    { lift: 'Incline Press' },
    'a swap to an exercise below, nothing done',
    { undo: true }
  ),
  swapAddedLeft: valued(
    'tap',
    (v: { lift: string; was: string }) => `${v.lift} added for the sets left. Sets done stay on ${v.was}.`,
    { lift: 'Incline Press', was: 'Bench Press' },
    'a swap with sets done and sets left',
    { undo: true }
  ),
  swapAddedAfter: valued(
    'tap',
    (v: { lift: string; was: string }) => `${v.lift} added after ${v.was}`,
    { lift: 'Incline Press', was: 'Bench Press' },
    'a swap with every set done',
    { undo: true }
  ),
  swapped: valued(
    'tap',
    (v: { lift: string }) => `Swapped to ${v.lift}`,
    { lift: 'Incline Press' },
    'a swap with nothing done',
    { undo: true }
  ),
  swapOwnLoads: valued(
    'tap',
    (v: { max: string; lift: string }) => `Your ${v.max} max is for ${v.lift}, so this lift uses its own weights.`,
    { max: '270 lb', lift: 'Bench Press' },
    'a swap of a lift done at percentages of its training max',
    { undo: true }
  ),
  addedWithSets: valued(
    'tap',
    (v: { lift: string; n: number }) => `${v.lift} added: ${count(v.n, 'set')}`,
    { lift: 'Pull-Up', n: 3 },
    'an exercise added to the workout'
  ),
  nameTheExercise: fixed('tap', 'Give the exercise a name', 'Your Own Exercise saved with no name'),
  pickMainMuscle: fixed('tap', 'Pick the main muscle it trains', 'Your Own Exercise saved with no main muscle'),
  staysAssisted: fixed(
    'tap',
    'Sets were logged with machine help, so it stays assisted.',
    "an assisted exercise's help taken off with sets logged"
  ),
  staysWeighted: fixed(
    'tap',
    'Not changed: logged with added weight. For machine help, pick **Assisted Pull-Up** or **Assisted Dip**.',
    'machine help asked of an exercise logged with added weight'
  ),
  exCreated: valued(
    'tap',
    (v: { lift: string }) => `${v.lift} created`,
    { lift: 'Band Face Pull' },
    "Your Own Exercise made from a day's picker"
  ),
  exCreatedAdded: valued(
    'tap',
    (v: { lift: string }) => `${v.lift} created and added`,
    { lift: 'Band Face Pull' },
    'Your Own Exercise made and added to the workout'
  ),
  exCreatedSwapped: valued(
    'tap',
    (v: { lift: string }) => `${v.lift} created and swapped in`,
    { lift: 'Band Face Pull' },
    'Your Own Exercise made in a swap'
  ),
  exerciseCreated: fixed('tap', 'Exercise created', 'Your Own Exercise made from Settings'),
  exerciseNameTaken: fixed(
    'tap',
    'An exercise already has that name. Pick another.',
    'an exercise made, or renamed, to the name of one there is already, a library one included'
  ),
  variationMade: valued(
    'tap',
    (v: { lift: string }) => `${v.lift} made`,
    { lift: 'Paused Bench Press' },
    'Make Variation from Edit Exercise'
  ),
  exerciseSaved: fixed('tap', 'Exercise saved', 'Your Own Exercise changed'),

  // ---- Routines.
  routineReady: valued(
    'tap',
    (v: { name: string }) => `${v.name} is ready.`,
    { name: 'Full Body, 3 Days' },
    'a ready-made routine picked and made active'
  ),
  routineUsed: valued(
    'tap',
    (v: { name: string }) => `${v.name} is your routine now.`,
    { name: 'Full Body, 3 Days' },
    'a routine picked, or Use This Routine',
    { undo: true }
  ),
  routineCopied: valued(
    'tap',
    (v: { name: string }) => `${v.name} copied`,
    { name: 'Full Body, 3 Days' },
    'Copy Routine',
    { undo: true }
  ),
  addToFirstDay: fixed('tap', 'Now add exercises to each workout.', 'Build Your Own saved', { ms: STAY_MS.seven }),
  nameIt: fixed('tap', 'Type a name first.', 'a routine or a day renamed to nothing'),
  dayPut: valued(
    'tap',
    (v: { day: string; place: string }) => `${v.day} added on ${v.place}`,
    { day: 'Push', place: 'Friday' },
    'a day added to the routine, new, copied or from a ready-made one',
    { undo: true }
  ),
  daysFull: valued(
    'tap',
    (v: { n: number }) => `A routine holds up to ${count(v.n, 'day')}.`,
    { n: 14 },
    'Add Day on a routine at its longest'
  ),
  routineNameTaken: fixed('tap', 'A routine already has that name. Pick another.', 'a routine given a name in use'),
  dayGone: fixed('tap', 'That routine day no longer exists', 'a routine change on a day removed meanwhile'),
  dayChanged: fixed(
    'tap',
    'That day changed. Edit it in Plan.',
    "a workout's change kept in the plan on a day changed meanwhile"
  ),

  // ---- Starting a workout.
  workoutOpenFirst: fixed(
    'tap',
    'Your workout is open. Complete or discard it first.',
    'Start with a workout already open'
  ),
  workoutDiscarded: fixed('tap', 'Workout discarded', 'Discard on a workout, or Discard and Start', { undo: true }),
  trimmed: valued('tap', (v: { est: string }) => `Trimmed to ${v.est}`, { est: '~45 min' }, 'Short on Time', {
    undo: true
  }),
  startedSame: valued(
    'tap',
    (v: { day: string }) => `${v.day} started with the same exercises`,
    { day: 'Push' },
    'Do Again on a past workout of a plan day'
  ),
  startedFreestyle: fixed('tap', 'Started as a Freestyle workout', 'Do Again on a past freestyle workout'),
  equipChanged: valued(
    'tap',
    (v: { said: readonly string[] }) =>
      v.said.length === 1 ? v.said[0] : `${v.said.length} exercises changed to fit your equipment`,
    { said: ['Barbell Bench Press → Dumbbell Bench Press'] },
    'Limited Equipment in a workout in progress',
    { undo: true }
  ),
  nothingFits: fixed('tap', 'Nothing in this workout fits that equipment', 'Limited Equipment with nothing left'),

  // ---- Demo data.
  demoOffAccount: fixed('tap', 'Demo data stays off your account.', 'demo data loaded while signed in', {
    ms: STAY_MS.six
  }),
  demoLoaded: fixed('tap', 'Demo data loaded', 'Load Demo Data', { undo: true }),

  // ---- Fields and moves. A sheet with something typed in it is never closed unasked, by a tap outside it or by Back.
  saveOrCancel: fixed(
    'tap',
    'Save or cancel first. Your changes are still here.',
    'leaving a sheet with changes not saved'
  ),
  pickEarlierDate: fixed('tap', 'Pick today or an earlier date', 'a date ahead of today, in a sheet or a past workout'),
  movedTo: valued(
    'tap',
    (v: { pos: number }) => `Moved to position ${v.pos}`,
    { pos: 2 },
    'an exercise moved in the workout'
  ),
  movedWay: valued(
    'tap',
    (v: { up: boolean }) => `Moved ${v.up ? 'up' : 'down'}`,
    { up: true },
    'a section moved by key'
  ),

  // ---- History.
  cardioToDeleted: fixed('tap', 'Cardio entry moved to **Recently Deleted**', 'a cardio entry deleted', { undo: true }),
  deletedForGood: fixed('tap', 'Deleted for good', 'Delete for Good in Recently Deleted', { undo: true }),
  deletedCleared: fixed('tap', '**Recently Deleted** cleared', 'Delete All for Good', { undo: true }),
  restored: valued(
    'tap',
    (v: { kind: 'session' | 'cardio' | 'routine' }) =>
      `${v.kind === 'session' ? 'Workout' : v.kind === 'cardio' ? 'Cardio entry' : 'Routine'} restored`,
    { kind: 'session' },
    'Restore in Recently Deleted',
    { undo: true }
  ),
  sessionDeleted: fixed('tap', 'Workout deleted', 'a past workout deleted', { undo: true }),

  // ---- Import.
  notBackupText: fixed('tap', 'That is not valid backup text', 'Restore from text that is not a backup'),
  notOurBackup: fixed('tap', `That file is not a backup from ${APP_NAME}`, 'Restore from a file of another app'),
  backupUnreadable: fixed('tap', 'That backup could not be read', 'Restore from a damaged backup'),
  backupEmpty: fixed('tap', 'No workouts found in that backup', 'Restore from a backup with no workouts'),
  backupImported: fixed('tap', 'Backup imported', 'Restore done', { undo: true }),
  chooseColumns: fixed(
    'tap',
    'Choose the date, exercise, and reps columns, or the date and bodyweight',
    'an import with its columns not chosen'
  ),
  imported: valued(
    'tap',
    (v: { said: string }) => v.said,
    { said: 'Imported 12 workouts' },
    'an import saved, its count said',
    { undo: true }
  ),
  importedRoutine: valued(
    'tap',
    (v: { said: string; days: string; perWeek: number }) =>
      `${v.said}. Your routine: ${v.days}, about ${count(v.perWeek, 'day')} a week. Change it in **Plan**.`,
    { said: 'Imported 12 workouts', days: 'Push, Pull, and Legs', perWeek: 3 },
    'a first import, a routine made from it',
    { undo: true, ms: STAY_MS.nine }
  ),
  importedPick: valued(
    'tap',
    (v: { said: string }) => `${v.said}. Now pick the routine you follow, or the closest one.`,
    { said: 'Imported 12 workouts' },
    'a first import with no routine to make',
    { undo: true, ms: STAY_MS.eight }
  ),
  fileUnreadable: fixed('tap', 'Could not read that file', 'an import file that cannot be read'),

  // ---- The muscle map and notes' pictures.
  muscleOf: valued(
    'tap',
    (v: { muscle: string; role: 'main' | 'helper' | null }) => `${v.muscle}${v.role ? `: ${v.role}` : ''}`,
    { muscle: 'Chest', role: 'main' },
    'a muscle tapped on the 3D body'
  ),
  notePicsFull: valued(
    'tap',
    (v: { most: number }) => `A note holds ${v.most} pictures`,
    { most: 4 },
    'a picture added to a full note'
  ),
  notePicRefused: valued(
    'tap',
    (v: { why: string }) => v.why,
    { why: 'That photo could not be added' },
    'a picture that cannot be used; the picture code words why'
  ),
  notePicFailed: fixed('tap', 'That photo could not be added', 'a picture that fails to save'),
  pictureRemoved: fixed('tap', 'Picture removed', "a note's picture removed", { undo: true }),

  // ---- Notes the app says once.
  photoSoft: fixed(
    'note',
    'Your photo looks soft. Pick it again with **Change Photo**.',
    'the menu shows a photo an older build kept small',
    { ms: STAY_MS.seven }
  ),
  lockedScreen: fixed(
    'note',
    'A locked screen delays the alert until you unlock. **Settings** can keep the screen on.',
    'the first rest with the screen allowed to lock',
    { ms: STAY_MS.six }
  ),

  // ---- A workout set aside.
  parkedRemoved: valued(
    'news',
    (v: { until: string }) => `The workout set aside was removed: it was kept until ${v.until}.`,
    { until: 'Mon Nov 9' },
    'a workout set aside past its time'
  ),
  parkedSaveFirst: fixed(
    'news',
    'Not done: save or discard this workout first. The one set aside then comes back.',
    'bringing back a workout set aside while another is open'
  ),

  // ---- Plan.
  styleSet: valued(
    'tap',
    (v: { lift: string; style: string }) => `${v.lift}: ${v.style}`,
    { lift: 'Back Squat', style: 'Top Set + Back-Offs' },
    "a planned exercise's sets filled in as another style",
    { undo: true }
  ),
  setsRemoved: valued(
    'tap',
    (v: { sets: string }) => `${v.sets} removed`,
    { sets: '3 sets' },
    "a line of sets taken out of an exercise's plan",
    { undo: true }
  ),
  weekRemoved: valued(
    'tap',
    (v: { week: number }) => `Week ${v.week} removed`,
    { week: 4 },
    "a week taken out of an exercise's plan",
    { undo: true }
  ),
  exRemovedFrom: valued(
    'tap',
    (v: { lift: string }) => `${v.lift} removed`,
    { lift: 'Pull-Up' },
    'an exercise removed from a plan day',
    { undo: true }
  ),
  routinesRemoved: valued(
    'tap',
    (v: { n: number }) => `${count(v.n, 'routine')} removed`,
    { n: 2 },
    'empty routines removed',
    { undo: true }
  ),
  routineDeleted: fixed('tap', 'Routine deleted', 'a routine deleted', { undo: true }),
  restDayAdded: valued('tap', (v: { n: number }) => `Day ${v.n} added as rest`, { n: 4 }, 'Add Rest Day', {
    undo: true
  }),
  dayChangedElsewhere: fixed(
    'tap',
    'That day changed on another device. Nothing was removed.',
    'a day removed after another device changed it'
  ),
  dayRemoved: valued('tap', (v: { day: string }) => `${v.day} removed`, { day: 'Push' }, 'a plan day removed', {
    undo: true
  }),
  exerciseDeleted: fixed('tap', 'Exercise deleted', 'Your Own Exercise deleted', { undo: true }),
  rangeSet: valued(
    'tap',
    (v: { range: string }) => `Range set to ${v.range}`,
    { range: '8 to 12' },
    'a rep range picked'
  ),
  nowRestDay: valued(
    'tap',
    (v: { day: string }) => `${v.day} is now a rest day. Its exercises are kept.`,
    { day: 'Day 3' },
    'a day turned into rest',
    { undo: true }
  ),
  trainingAgain: valued(
    'tap',
    (v: { day: string }) => `${v.day} is a training day again`,
    { day: 'Day 3' },
    'a rest day turned back',
    { undo: true }
  ),
  movedToDay: valued(
    'tap',
    (v: { lift: string; day: string }) => `${v.lift} moved to ${v.day}`,
    { lift: 'Pull-Up', day: 'Upper' },
    'an exercise moved to another day',
    { undo: true }
  ),
  weekdaysNeedSeven: valued(
    'tap',
    (v: { days: number; over: number }) => `**Set Weekdays** needs ${v.days} days or fewer. Remove ${v.over} first.`,
    { days: 7, over: 1 },
    'Set Weekdays with more than seven days'
  ),
  daysPinned: fixed('tap', 'Each workout has its weekday now', 'Set Weekdays chosen', { undo: true }),
  daysCycle: fixed('tap', 'Workouts now follow in order, on any day', 'In Order chosen', { undo: true }),
  dayIsNow: valued(
    'tap',
    (v: { day: string; place: string }) => `${v.day} is now ${v.place}`,
    { day: 'Push', place: 'Day 2' },
    'a day moved in the week or the cycle',
    { undo: true }
  ),

  // ---- Problem reports.
  imageTooBig: valued(
    'tap',
    (v: { mb: number }) => `That image is over ${v.mb} MB. Try a screenshot instead.`,
    { mb: 10 },
    "a report's image over the size"
  ),
  imageOnly: fixed('tap', 'Only an image can be attached.', 'a report given a file that is not an image'),
  pictureTooLarge: fixed('tap', 'That picture is too large', "a report's picture too large once redrawn"),
  imageUnreadable: fixed(
    'tap',
    'Could not read that image. Try a PNG or JPG screenshot.',
    "a report's image that cannot be read"
  ),
  workoutOpenElsewhere: fixed(
    'news',
    'A workout is open on another device. This one saves when you finish.',
    'the rows find a workout open on another device'
  ),

  // ---- Settings.
  layoutBack: valued(
    'tap',
    (v: { tab: string }) => `${v.tab} is back to its usual layout`,
    { tab: 'Today' },
    'Default Layout on a tab',
    { undo: true }
  ),
  layoutDefault: fixed('tap', 'Default layout on every tab', 'Default Layout', { undo: true }),
  sectionsShown: fixed('tap', 'Every section shown', 'Show Everything', { undo: true }),
  orderReset: fixed('tap', 'Section order reset on every tab', 'Reset Order', { undo: true }),
  gymIn: valued('tap', (v: { unit: string }) => `Your gym in ${v.unit}`, { unit: 'kg' }, "Your Gym's unit changed", {
    undo: true
  }),
  keepOnePlate: fixed('tap', 'Keep at least one plate', 'the last plate taken off'),
  plateWeight: valued(
    'tap',
    (v: { most: string }) => `Type the weight printed on the plate, up to ${v.most}`,
    { most: '100 lb' },
    'a plate typed out of range'
  ),
  plateTwice: fixed('tap', 'That plate is already on the list', 'a plate added twice'),
  platesMost: valued(
    'tap',
    (v: { most: number }) => `${v.most} plates at most. Tap one to take it off.`,
    { most: 12 },
    'a plate added to a full list'
  ),
  gymCleared: fixed('tap', 'Your gym cleared: each lift goes up by its usual step', 'Clear Your Gym', { undo: true }),
  focusMost: valued(
    'tap',
    (v: { most: string }) => `${v.most} at most. Tap one to take it off.`,
    { most: 'Three' },
    'a third weekly target raised'
  ),
  ownTargetKept: valued(
    'tap',
    (v: { muscle: string }) => `Your own ${v.muscle} target stays. **Default Targets** puts the app's back.`,
    { muscle: 'Chest' },
    'a weekly target raised that was typed, nothing else moved',
    { ms: STAY_MS.eight }
  ),
  ownTargetKeptUndo: valued(
    'tap',
    (v: { muscle: string }) => `Your own ${v.muscle} target stays. **Default Targets** puts the app's back.`,
    { muscle: 'Chest' },
    'a weekly target raised that was typed, others moved',
    { undo: true, ms: STAY_MS.eight }
  ),
  targetsMoved: valued(
    'tap',
    (v: { n: number }) => `Weekly targets moved for ${count(v.n, 'muscle')}. Typed ones stay.`,
    { n: 2 },
    'a weekly target raised or put back',
    { undo: true }
  ),
  targetRaised: valued(
    'tap',
    (v: { muscle: string; sets: number; others: boolean }) =>
      `${v.muscle} first, at ${count(v.sets, 'set')} a week.${v.others ? ' The other targets go down. Typed ones stay.' : ''}`,
    { muscle: 'Hamstrings', sets: 13, others: true },
    'a weekly target raised',
    { undo: true }
  ),
  routineUpdated: valued(
    'tap',
    (v: { name: string; n: number }) => `${v.name}: ${count(v.n, 'exercise')} updated`,
    { name: 'Full Body, 3 Days', n: 6 },
    'Apply, in You, to the routine in use',
    { undo: true }
  ),
  targetsDefault: fixed('tap', '**Weekly Set Targets** back to the defaults', 'Default Targets', { undo: true }),
  targetFollows: valued(
    'tap',
    (v: { muscle: string; what: string }) => `${v.muscle} goes by ${v.what}`,
    { muscle: 'Chest', what: 'your plan' },
    "a muscle's own target taken off",
    { undo: true }
  ),
  trackedOnly: valued(
    'tap',
    (v: { muscle: string }) => `${v.muscle} is tracked only`,
    { muscle: 'Forearms' },
    "a muscle's target taken off",
    { undo: true }
  ),
  forgotten: fixed('tap', 'Forgotten', 'Forget a log kept aside'),
  tipsAgain: fixed('tap', 'Tips show again as you go', 'Show Tips Again'),
  logCleared: fixed('tap', 'Log cleared', 'Clear Log in Diagnostics'),
  savedToAccount: fixed('tap', 'Saved to your account', 'Save Now, saved'),
  demoCleared: fixed('tap', 'Demo data cleared', 'Clear Demo Data', { undo: true }),
  everythingErased: fixed('tap', 'Everything erased', 'Erase Everything', { undo: true }),
  rirModeOff: fixed('tap', 'RIR off: every working set counts', 'Reps in Reserve set off in Settings'),
  rirModeCal: fixed('tap', 'RIR corrected by your calibration sets', 'Reps in Reserve set to calibrated'),
  rirModeOn: fixed('tap', 'RIR on, used as logged', 'Reps in Reserve set on'),
  halfCounts: valued(
    'tap',
    (v: { label: string }) => `${v.label} now counts as half a set`,
    { label: 'RIR 5' },
    'easier sets counted as half',
    { undo: true }
  ),
  onlyHardCounts: valued(
    'tap',
    (v: { effort: string }) => `Only ${v.effort} counts`,
    { effort: 'RIR 4 or less' },
    'easier sets not counted',
    { undo: true }
  ),

  // ---- The screen kept on, Today's fields.
  wakeRefused: fixed('tap', 'This browser would not keep the screen on', 'Keep Screen On refused'),
  bodyweightIn: valued(
    'tap',
    (v: { unit: string }) => `Bodyweight in ${v.unit}`,
    { unit: 'kg' },
    'the bodyweight unit changed',
    { undo: true }
  ),
  enterBodyweight: fixed('tap', 'Enter a bodyweight', 'a weigh-in saved blank'),
  bodyweightRange: valued(
    'tap',
    (v: { least: string; most: string }) => `Bodyweight must be between ${v.least} and ${v.most}`,
    { least: '50', most: '700 lb' },
    'a weigh-in out of range'
  ),
  bodyweightLogged: fixed('tap', 'Bodyweight logged', 'a weigh-in saved'),
  bodyweightReplaced: fixed('tap', "That day's bodyweight replaced", 'a second weigh-in saved for one day', {
    undo: true
  }),
  entryDeleted: fixed('tap', 'Entry deleted', 'a weigh-in or measurement deleted', { undo: true }),
  tooLarge: valued(
    'tap',
    (v: { what: string }) => `${v.what} looks too large. Check the number.`,
    { what: 'Waist' },
    'a measurement far too large'
  ),
  enterMeasurement: fixed('tap', 'Enter at least one measurement', 'measurements saved blank'),
  measurementsSaved: fixed('tap', 'Measurements saved', 'measurements saved', { undo: true }),
  accountLineHidden: fixed(
    'tap',
    'Hidden. **Sign In** and **Create Account** stay in the menu at the top right.',
    "Today's account line hidden"
  ),
  installLineHidden: valued(
    'tap',
    (v: { ios: boolean }) =>
      `Hidden. **${v.ios ? 'Add to Home Screen' : 'Install'}** stays in the menu, under **Your Data and Backups**.`,
    { ios: true },
    "Today's install line hidden"
  ),
  heightLb: fixed('tap', "Enter height like 5'10, or 70 inches", 'a height that cannot be read, in lb'),
  heightCm: fixed('tap', 'Enter height in cm, like 178', 'a height that cannot be read, in kg'),
  heightSet: valued('tap', (v: { height: string }) => `Height ${v.height}`, { height: "5'10" }, 'a height saved'),

  // ---- One workout open in two places.
  editClosedElsewhere: fixed(
    'news',
    'The edit in progress was closed on another device.',
    'an edit closed on another device'
  ),
  editingElsewhere: valued(
    'news',
    (v: { day: string; date: string }) => `Now editing ${v.day}, ${v.date}, opened on another device.`,
    { day: 'Push', date: 'Mon Nov 9' },
    'another workout opened for editing on another device'
  ),
  editingOtherElsewhere: fixed(
    'news',
    'Another device opened a different workout to edit.',
    'a workout not on this phone opened for editing on another device'
  ),
  editReplacedElsewhere: fixed(
    'news',
    'The edit in progress was replaced by the workout on another device.',
    'an edit replaced by a workout on another device'
  ),
  savedJoined: valued(
    'news',
    (v: { where: string }) => `Your workout was saved ${v.where}. Sets done here since were added to it.`,
    { where: 'on another device' },
    'the workout finished elsewhere, sets done here joined to it'
  ),
  savedChanged: valued(
    'news',
    (v: { where: string }) => `Your workout was saved ${v.where}. Your changes here were added to it.`,
    { where: 'on another device' },
    'the workout finished elsewhere, changes here joined to it'
  ),
  keptInHistory: valued(
    'news',
    (v: { where: string; open: boolean; cardio: boolean }) =>
      `Your workout was ${v.open ? 'replaced by the one' : 'closed'} ${v.where}. Your ${v.cardio ? 'cardio is' : 'sets are'} in **History**.`,
    { where: 'on another device', open: true, cardio: false },
    'the workout replaced or closed elsewhere, sets done here kept'
  ),
  replacedSaved: valued(
    'news',
    (v: { where: string }) => `Your workout was replaced by the one ${v.where}. Your sets are in **History**.`,
    { where: 'on another device' },
    'the workout replaced elsewhere, its sets saved there'
  ),
  replaced: valued(
    'news',
    (v: { where: string }) => `Your workout was replaced by the one ${v.where}.`,
    { where: 'on another device' },
    'the workout replaced elsewhere'
  ),
  savedElsewhere: valued(
    'news',
    (v: { where: string }) => `Your workout was saved ${v.where}.`,
    { where: 'on another device' },
    'the workout finished elsewhere'
  ),
  closedElsewhere: valued(
    'news',
    (v: { where: string }) => `Your workout was closed ${v.where}.`,
    { where: 'on another device' },
    'the workout discarded elsewhere'
  ),
  setsSavedHistory: fixed(
    'news',
    'Sets ticked on another device were saved in **History**.',
    'sets from another device kept as a workout'
  ),
  setsAddedHere: fixed(
    'news',
    'Sets ticked on another device were added to the workout saved here.',
    'sets from another device joined to a workout saved here'
  ),
  cardioSavedHistory: fixed(
    'news',
    'Cardio logged on another device was saved in **History**.',
    'cardio from another device kept as a workout'
  ),
  cardioAddedHere: fixed(
    'news',
    'Cardio logged on another device was added to the workout saved here.',
    'cardio from another device joined to a workout saved here'
  ),
  changesAddedHere: fixed(
    'news',
    'Changes made on another device were added to the workout saved here.',
    'changes from another device joined to a workout saved here'
  ),
  changedInTabs: valued(
    'news',
    (v: { n: number; later: boolean }) =>
      `${v.n} item${v.n === 1 ? ' was' : 's were'} changed in two tabs at once. ${v.later ? 'The later change' : "The other tab's change"}${v.n === 1 ? ' was' : 's were'} kept.`,
    { n: 1, later: true },
    'one item changed in two tabs before either heard the other'
  ),
  editedOnTwo: valued(
    'news',
    (v: { n: number }) => `${v.n} item${v.n === 1 ? ' was' : 's were'} edited on two devices. The later edit was kept.`,
    { n: 1 },
    'one item changed on two devices'
  ),

  // ---- The workout.
  minutesRange: valued(
    'tap',
    (v: { most: number }) => `Minutes from 1 to ${v.most}`,
    { most: 360 },
    "a past workout's minutes out of range"
  ),
  cardioOnlySaved: fixed('tap', 'Cardio saved. No lifting was logged.', 'Complete Workout with cardio and no set done'),
  markOneSet: fixed('tap', 'Mark at least one set done', 'Complete Workout with nothing done'),
  sessionUpdated: fixed('tap', 'Workout updated.', 'an edited workout saved'),
  workoutBack: fixed(
    'tap',
    'Your workout in progress is back: **Resume** it on Today.',
    'the workout set aside for an edit, back once the edit ends'
  ),
  addWeightFirst: fixed('tap', 'Add the weight first', 'a tick on a set with no weight'),
  /* What a missed set does, as the next target reads it (a set short of the range): it never earns a step up. A step
     earned by a full workout before it still stands, so "keeps the load from going up" would be false there. */
  loggedMissed: fixed('tap', 'Logged as missed.', 'a set ticked at 0 reps'),
  pr: valued(
    'pr',
    (v: { kind: string; lift: string; set: string; beat: string }) => `${v.kind}: ${v.lift}, ${v.set}${v.beat}`,
    { kind: 'Weight PR', lift: 'Bench Press', set: '225 × 5', beat: ', up from 220 × 5' },
    'a set ticked that is a PR',
    { ms: STAY_MS.pr }
  ),
  mixedLoad: valued(
    'tap',
    (v: { load: string; above: boolean; last: string; as: string }) =>
      `${v.load} is ${v.above ? 'well above' : 'well below'} last time's ${v.last}. This one is logged as ${v.as}.`,
    { load: '60 kg', above: false, last: '135 lb', as: 'kg' },
    "a load far from last time's, in another unit",
    { ms: STAY_MS.seven }
  ),
  setChanged: fixed('tap', 'That set changed. Nothing was removed.', '− Set on a set changed meanwhile'),
  loggedSetRemoved: fixed('tap', 'Logged set removed', '− Set on a logged set', { undo: true }),
  setRemoved: fixed('tap', 'Set removed', '− Set', { undo: true }),
  exerciseChanged: fixed(
    'tap',
    'That exercise changed. Nothing was removed.',
    'Remove on an exercise changed meanwhile'
  ),
  doneChanged: fixed(
    'tap',
    'That exercise changed. Check its sets.',
    'A set far off, its question answered on an exercise changed meanwhile'
  ),
  exerciseRemoved: fixed('tap', 'Exercise removed', 'Remove from Today, or − Set on the last set', { undo: true }),
  entryChanged: fixed('tap', 'That entry changed. Nothing was removed.', 'Remove on a cardio entry changed meanwhile'),
  cardioRemoved: valued(
    'tap',
    (v: { what: string }) => `${v.what} removed`,
    { what: 'Treadmill Walk' },
    'a cardio entry removed from the workout',
    { undo: true }
  ),
  enterRepsFirst: fixed('tap', 'Enter reps first', 'Fill with no reps typed'),
  markNeeds: valued(
    'tap',
    (v: { set: string }) => `${v.set} needs its own weight and reps`,
    { set: 'Set 2' },
    'Mark All Done with a set that has nothing to take, or a number far off'
  ),
  warmupAdded: fixed('tap', 'Warm-up set added', 'Add Warm-Up'),
  setsSkipped: valued('tap', (v: { sets: string }) => `${v.sets} skipped`, { sets: '2 sets' }, 'Skip Remaining', {
    undo: true
  }),
  setsLogged: valued(
    'tap',
    (v: { sets: string; at: string | null }) => `${v.sets} logged${v.at ? ` at ${v.at}` : ''}`,
    { sets: '2 sets', at: '185 × 8' },
    'Mark All Done',
    { undo: true }
  ),
  filledSame: valued(
    'tap',
    (v: { day: string | null }) => `Filled in from ${v.day ? fmtDateFrom(v.day, today()) : 'last time'}`,
    { day: '2026-12-16' },
    'Same as Last Time',
    { undo: true }
  ),
  noLastTime: fixed('tap', 'No last time to fill in from', 'Same as Last Time with no lift done before'),
  dropAdded: fixed('tap', 'Drop set added', 'Add Drop Set'),
  savedForLater: fixed('tap', 'Saved. **Resume** it from Today.', 'Save for Later'),

  supersetPlan: fixed(
    'tap',
    'Superset. **Complete Workout** offers to keep it in your plan.',
    'two exercises joined in a planned workout'
  ),
  supersetHere: fixed('tap', 'Superset for this workout', 'two exercises joined in a freestyle workout'),
  everyStarted: fixed(
    'tap',
    'Every exercise is started, so nothing changed',
    'Make It Lighter with every exercise started'
  ),
  madeLighter: valued(
    'tap',
    (v: { n: number }) => `Made ${count(v.n, 'exercise')} lighter`,
    { n: 4 },
    'Make It Lighter',
    {
      undo: true
    }
  ),
  calBackIn: valued(
    'tap',
    (v: { weeks: number }) => `The RIR check will come back in ${v.weeks} weeks`,
    { weeks: 4 },
    'Not Now on the RIR check'
  ),
  discardedEmpty: fixed('tap', 'Workout discarded', 'Discard on a workout with nothing entered'),
  noChanges: fixed('tap', 'No changes made', 'Discard on an edit with nothing changed'),
  editsDiscarded: fixed('tap', 'Edits discarded', 'Discard confirmed on an edit')
};

/** The values each message's words take, by its id: void for fixed words. */
export type MsgVals = { [K in keyof typeof TABLE]: (typeof TABLE)[K] extends Msg<infer V> ? V : never };
/** A message's id. */
type MsgId = keyof MsgVals;
/** The id of a message of fixed words. */
export type FixedId = { [K in MsgId]: MsgVals[K] extends void ? K : never }[MsgId];
/** The id of a message whose words take values. */
export type ValuedId = Exclude<MsgId, FixedId>;
/** Every message, by its id. */
export const MSG: { readonly [K in MsgId]: Msg<MsgVals[K]> } = TABLE;

/** A message's words with the values given. */
export function wordsOf<K extends MsgId>(id: K, v: MsgVals[K]): string {
  const m: Msg<MsgVals[K]> = MSG[id];
  return m.words(v);
}
