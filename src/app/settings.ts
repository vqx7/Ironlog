/* Settings: every group, the account and sync lines of Your
   data, drawn by lit-html as src/23-history-settings.js and the account part
   of src/14-account.js drew them, and the actions and fields that change
   what it shows, each change to the log through `act`. What Settings opens
   or starts elsewhere is reached by the button's data-act through events.ts's
   table (actsapp.ts, account.ts, importflow.ts, demo.ts): the sheets (backup text, the save kept
   aside, diagnostics, the guide, reports, import), the backup files, Install,
   Undo, demo data's Load and the account's own actions (sign in, sign out,
   delete). */

import { bwSettings } from './bwnudge';
import { picsClear } from './pics';
import { photoForget, photoRemove } from './photo';
import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { repeat } from 'lit-html/directives/repeat.js';
import { APP_NAME, APP_VERSION, COPYRIGHT, DISPLAY_VERSION, PREVIEW_NAME, VERSION_LINE } from './config';
import { parkSettle } from './park';
import { act } from './act';
import { MK, ML, MUSCLES, TARGETED, TRACK_ONLY } from './library';
import {
  ACCENT0,
  ACCENTS,
  STYLES,
  styleNow,
  BW_EVERY,
  DEFAULT_HIDDEN,
  HIDEABLE,
  HIDEABLE_KEYS,
  HIDE_TABS,
  defaultOrder,
  BW_EVERY_DEFAULT,
  bwEveryKept
} from './layout';
import {
  FOCUS_MAX,
  PRIORITY_TIP,
  RAISE_TIP,
  PROF_DAYS,
  PROF_EXP,
  profExpTip,
  PROF_GOALS,
  profGoalTip,
  profClean
} from './profile';
import { PLATE_MAX, PLATES_MOST, dbListOf, gymClean, plateOk } from './gym';
import { WEEKDAYS, fmtDate, fmtG, stampShort } from './format';
import { CAL_WEEKS, CAL_MIN } from './setread';
import { TRASH_DAYS, rec, LIMITS } from './records';
import { EPS_SAME, iso, weekFromOf, numIn, numWord, r1, upFirst, MINUTE_S, SECOND_MS, HOUR_MIN, DAY_MIN } from './util';
import { stripDemo } from './chunks';
import { normalize } from './normalize';
import { unreadForget } from './logstore';
import {
  ENV,
  asideClear,
  asideList,
  backupDue,
  logNearFull,
  demoRestore,
  device,
  log,
  logBuf,
  logClear,
  undoStack,
  unreadableRaw,
  UNDO_DAYS
} from './storage';
import { cloudPull, cloudStop, cq, photoSyncSoon, setCloud } from './sync';
import { rowsDiag } from './rows';
import { timings } from './timing';
import type { TimedPart } from './timing';
import { AUTH, FB, noSignalSaid } from './providers';
import {
  activeRoutine,
  appBand,
  appU,
  barKg,
  calStats,
  defBand,
  EX,
  fmtWApp,
  gymOf,
  hasTarget,
  invalidate,
  prof,
  profRule,
  typedBoundApp,
  weekFrom,
  pushes,
  priority
} from './live';
import { acct, cloud, setState, state, ui } from './store';
import { effName, effShow, halfLbl, rirOff, rirScale } from './effort';
import { canInstallHere, coarse, installKind, isStandalone } from './env';
import { drawScreen, fieldValue, howText, labelTip, pageTitle, placed, section, tabFoot, tipButton } from './view';
import type { Field } from './view';
import type { DbRack, Gym, MuscleKey, PlanItem, Profile, Routine, Settings } from './types';

/** The example dumbbell rack Your gym's fields show, per unit: from, to, a step, and a finer step up to a weight. */
const DB_EXAMPLE = {
  lb: { lo: 5, hi: 120, st: 5, fine: 2.5, fineTo: 25 },
  kg: { lo: 2, hi: 50, st: 2, fine: 1, fineTo: 10 }
} as const;
/** A dumbbell rack's weights listed in full up to RACK_LIST.whole, else the first RACK_LIST.head, an ellipsis and the last RACK_LIST.tail. */
const RACK_LIST = { whole: 9, head: 5, tail: 2 } as const;
/** The newest errors Settings lists. */
const LOG_SHOWN = 5;
import { HARD_RIR } from './formulas';
import { PROFILE_PLAN } from './routines';
import { CHANGE_PLATES, DEFAULT_STEP, PLATES_KG, PLATES_LB } from './units';
import { DEMO_WEEKS } from './importing';
import { adjOn, refreshEx, syncDraftPlan, unitWords, holdsChanged } from './worksets';
import { confirmBox, render, rerenderKeepScroll, setSaveState } from './page';
import { say, sayWith } from './toast';
import { undoLabel } from './display';
import { primeAudio, stopTimer, timerRefresh, wakeOff, wakeOn } from './timer';

/* ---------- settings other screens read ---------- */

/** How often the weigh-in reminder asks, in days (0 never; BW_EVERY_DEFAULT when unset). */
export function bwEvery(): 0 | 7 | 14 | 30 {
  const v = bwEveryKept(state.settings.bwEvery);
  return v === undefined ? BW_EVERY_DEFAULT : v;
}

/** The account's state in the version line's words (Settings > More), a lifter's words, not the sync's states. */
const ACCOUNT_WORD: Readonly<Record<typeof cloud.status, string>> = {
  local: 'off',
  connecting: 'connecting',
  saving: 'saving',
  synced: 'saved',
  offline: 'not reached'
};
/** What the suggestions are and are not, in full: the tip on Your data's line, and the first page's. */
export const SAFETY_TXT = `${APP_NAME} works out suggested loads and reps from your own log with published formulas and the rules of thumb in the **Guide**. They are estimates, not medical, physical therapy, or coaching advice, and they can be wrong. Use good technique, and safety bars or a spotter on heavy lifts. Stop on pain. Check with a doctor before starting or changing training, especially with an injury, a health condition, or a pregnancy. You train at your own risk.`;

/* ---------- Your training ---------- */

/** One routine item a profile's rules would change: its day, the item and the fields with their new values. */
interface ProfApply {
  di: number;
  it: PlanItem;
  ch: Partial<Pick<PlanItem, 'repMin' | 'repMax' | 'rir' | 'rest'>>;
}
/* Apply (V's answer 1): the profile's rules on the routine in use, only the
   fields a rule sets, on items where they differ. Rest is only raised, and a
   rest of 0 (no timer, on purpose) is left alone. Under a year, Apply only
   raises reps in reserve and keeps the routine's ranges: a ready-made
   routine's 5 x 5 or 10 to 15 was chosen on purpose, and 8 to 12 is where new
   exercises start. */
/** What Apply would change in a routine, item by item. */
export function profApplyList(R: Routine | null | undefined): ProfApply[] {
  const out: ProfApply[] = [];
  if (!R) return out;
  const nw = prof().exp === 'new';
  R.days.forEach((d, di) =>
    d.items.forEach(it => {
      const r = profRule(EX(it.exId));
      if (!r) return;
      const ch: ProfApply['ch'] = {};
      if (r.rest != null && +it.rest !== 0 && !(+it.rest >= r.rest)) ch.rest = r.rest;
      if (nw) {
        if (!(+it.rir >= r.rir)) ch.rir = r.rir;
      } else {
        if (it.repMin !== r.repMin) ch.repMin = r.repMin;
        if (it.repMax !== r.repMax) ch.repMax = r.repMax;
        if (it.rir !== r.rir) ch.rir = r.rir;
      }
      if (Object.keys(ch).length) out.push({ di, it, ch });
    })
  );
  return out;
}
/** What Apply changes, said in its question. */
function profApplyWhat(): string {
  const p = prof();
  const P = PROFILE_PLAN;
  const heavy = p.goal === 'both' ? P.both : P.strength;
  return p.exp === 'new'
    ? `${rirOff() ? 'Reps to spare' : 'Reps in Reserve'} go up to ${P.first.rirCompound} on compounds and ${P.first.rirIsolation} on isolation; rep ranges stay.`
    : `Heavy compounds go to ${heavy.repMin} to ${heavy.repMax} reps, ${heavy.rir} ${rirOff() ? 'to spare' : 'in reserve'}, and at least ${heavy.rest / MINUTE_S} minutes' rest.`;
}
/** Moves the app's own weekly targets from the old profile's to the new one's, leaving a target the lifter typed; returns what moved, as copies. */
export function profMoveBands(
  oldP: Profile,
  newP: Profile
): Partial<Record<MuscleKey, [[number, number], [number, number]]>> {
  const b = state.settings.bands;
  const moved: Partial<Record<MuscleKey, [[number, number], [number, number]]>> = {};
  for (const m of MK) {
    if (TRACK_ONLY.has(m)) continue;
    const o = appBand(m, oldP);
    if (b[m][0] !== o[0] || b[m][1] !== o[1]) continue;
    const to = appBand(m, newP);
    if (b[m][0] === to[0] && b[m][1] === to[1]) continue;
    moved[m] = [
      [b[m][0], b[m][1]],
      [to[0], to[1]]
    ];
    b[m] = [to[0], to[1]];
  }
  return moved;
}

function profChips(
  k: string,
  opts: readonly (readonly [string | number, string])[],
  cur: string | number | undefined,
  label: string
): TemplateResult {
  return html`<div class="ob-units" role="group" aria-label=${label}>${opts.map(
    ([v, l]) =>
      html`<button class=${cur === v ? 'chip on' : 'chip'} data-act="profSet" data-k=${k} data-v=${String(v)} aria-pressed=${String(cur === v)}>${l}</button>`
  )}</div>
`;
}
/** Your training's three questions (goal, years lifting, days a week), in Settings and on a first run's routine templates. */
export function profFields(): TemplateResult {
  const p = prof();
  return html`<div>
<p class="small muted u-m0-0-6_fw600"><span class="hastip" data-tip=${profGoalTip(rirOff())}>Goal</span></p>
${profChips('goal', PROF_GOALS, p.goal, 'Goal')}</div>
<div>
<p class="small muted u-m0-0-6_fw600"><span class="hastip" data-tip=${profExpTip(rirOff())}>Years Lifting</span></p>
${profChips('exp', PROF_EXP, p.exp, 'Years lifting')}</div>
<div>
<p class="small muted u-m0-0-6_fw600"><span class="hastip" data-tip="Ready-made routines that fit are marked when you pick one. Every other day fits 3 or 4.">Days a Week</span></p>
${profChips(
  'days',
  PROF_DAYS.map(d => [d, String(d)] as const),
  p.days,
  'Days a week'
)}</div>
`;
}
function profSub(): string {
  const p = prof();
  const a: string[] = [];
  const goal = p.goal ? PROF_GOALS.find(g => g[0] === p.goal) : undefined;
  if (goal) a.push(goal[1]);
  if (p.days) a.push(`${p.days} days`);
  if (priority().length)
    a.push(
      priority()
        .map(m => ML[m])
        .join(', ')
    );
  if (state.settings.timeBudget) a.push(`${state.settings.timeBudget} min`);
  if (weekFrom()) a.push(`week starts ${WEEKDAYS[weekFrom()]}`);
  if (!pushes()) a.push('weights held');
  return a.join(' · ') || 'not set';
}
/** Priority Muscles: a chip for each muscle, then, for the ones picked, whether its weekly target is raised. */
function priorityPart(): TemplateResult {
  const pri = priority();
  const f = prof().focus || [];
  const can = MUSCLES.filter(([k]) => pri.includes(k) && !TRACK_ONLY.has(k));
  const chips = (
    list: readonly (readonly [MuscleKey, string])[],
    on: readonly string[],
    action: string
  ): TemplateResult[] =>
    list.map(
      ([k, l]) =>
        html`<button class=${on.includes(k) ? 'chip on' : 'chip'} data-act=${action} data-m=${k} aria-pressed=${String(on.includes(k))}>${l}</button>`
    );
  return html`<p class="small muted u-m0-0-6_fw600"><span class="hastip" data-tip=${PRIORITY_TIP}>Priority Muscles</span></p>
<div class="chips" role="group" aria-label="Priority muscles">${chips(MUSCLES, pri, 'prio')}</div>
${
  can.length
    ? html`<p class="small muted u-m0-0-6_fw600 u-mt8"><span class="hastip" data-tip=${RAISE_TIP}>Raise Weekly Targets</span> <span class="muted u-fw400">${f.length} of ${FOCUS_MAX}</span></p>
<div class="chips" role="group" aria-label="Raise weekly targets">${chips(can, f, 'prioRaise')}</div>`
    : nothing
}`;
}
function profSettings(): TemplateResult {
  const s = state.settings;
  const R = activeRoutine();
  const ap = profApplyList(R);
  return html`${profFields()} <label class="field">${labelTip(
    'lt-timeBudget',
    'Lifting Time Budget (Minutes)',
    'Planned days whose time estimate runs over it are flagged. Rest per exercise is set in **Plan**; 0 s means no timer.'
  )}<input type="text" inputmode="numeric" data-bind="timeBudget" aria-labelledby="lt-timeBudget" .value=${fieldValue(s.timeBudget == null ? '' : String(s.timeBudget))} placeholder="e.g. 70"/></label> <label class="field">${labelTip(
    'lt-weekFrom',
    'Week Starts On',
    'Weeks start on this day everywhere: **This Week**, the calendar, your streak, and weekly sets. Workout days stay put.'
  )}<select data-bind="weekFrom" aria-labelledby="lt-weekFrom">${WEEKDAYS.map(
    (l, v) => html`<option value=${String(v)} .selected=${live(weekFrom() === v)}>${l}</option>
`
  )}</select></label>
<div>
<label class="check-inline"><input type="checkbox" data-bind="push" aria-labelledby="lt-push" .checked=${live(pushes())}/>${labelTip(
    'lt-push',
    'Push Me to Progress',
    "Off: every lift stays at last time's weight, nothing asks for more, and nothing is called stalled. Records and your streak still count. To hold one lift only, pick **Hold the Weight** under **Load** in **Plan**."
  )}</label>
${priorityPart()}
</div>
${
  ap.length
    ? html`<div class="panel row spread" id="profApply">
<p class="small u-m0_f1n1n180"><b>${ap.length} exercise${ap.length === 1 ? '' : 's'}</b> in ${R.name} differ from your profile.</p>
<button class="btn sm" data-act="profApply">Apply</button></div>
`
    : nothing
}`;
}

/* ---------- Your gym ---------- */

/** The dumbbell fields as typed, kept on screen (ui.gymDb) until From, To and Step make a rack, so a half-filled form is never thrown away or saved. */
type DbTyped = Partial<DbRack>;
const dbTyped = (): DbTyped | null => ui.gymDb ?? null;
const asRack = (d: DbTyped | null | undefined): DbRack | null =>
  d && d.lo != null && d.hi != null && d.st != null ? { ...d, lo: d.lo, hi: d.hi, st: d.st } : null;

function gymSub(): string {
  const g = gymOf();
  if (!g) return 'not set';
  const L = dbListOf(g.db);
  const parts: string[] = [];
  if (L) parts.push(`dumbbells ${fmtG(L[0] ?? 0)} to ${fmtG(L[L.length - 1] ?? 0)} ${g.u}`);
  if (g.kb) parts.push(`${g.kb.length} kettlebell${g.kb.length === 1 ? '' : 's'}`);
  if (g.plates) parts.push('plates');
  if (g.stack) parts.push(`stacks by ${fmtG(g.stack)}`);
  return parts.join(', ') || 'not set';
}
/** The unit Your gym's weights are labelled in: chosen there (until anything is saved), else the app's. */
function gymUnit(): 'lb' | 'kg' {
  const g = gymOf();
  return g ? g.u : ui.gymU || appU();
}
/** The gym to change: a copy of the saved one, or a new one in the unit chosen. */
function gymNext(): Gym {
  const g = gymOf();
  return g
    ? {
        ...g,
        ...(g.db ? { db: { ...g.db } } : {}),
        ...(g.kb ? { kb: g.kb.slice() } : {}),
        ...(g.plates ? { plates: g.plates.slice() } : {})
      }
    : { u: gymUnit() };
}
/* The usual plates of a unit, heaviest first, as Your gym's chips offer them: a new list on each call, so no caller
   can change the table (units.ts). Settings is their only reader. */
function usualPlates(u: string): number[] {
  return [...(u === 'kg' ? PLATES_KG : PLATES_LB)];
}
function gymSettings(): TemplateResult {
  const g = gymOf();
  const u = gymUnit();
  const typed = dbTyped();
  const d: DbTyped = typed || (g && g.db) || {};
  const v = (k: keyof DbRack): string => {
    const x = d[k];
    return x == null || !isFinite(x) ? '' : fmtG(x);
  };
  const lb = u === 'lb';
  const L = dbListOf(g && g.db);
  const plates = usualPlates(u);
  const on = g && g.plates ? g.plates : plates;
  const listTxt = (a: number[]): string =>
    a.length > RACK_LIST.whole
      ? `${a.slice(0, RACK_LIST.head).map(fmtG).join(', ')} … ${a.slice(-RACK_LIST.tail).map(fmtG).join(', ')}`
      : a.map(fmtG).join(', ');
  const half = !!typed && !dbListOf(asRack(typed));
  const pair = !!typed && !half && (typed.fine == null) !== (typed.fineTo == null);
  return html`${howText(
    'gym',
    `Set what your gym has, and suggestions use only loads you can make. Blank: loads step by ${DEFAULT_STEP.lb} lb or ${DEFAULT_STEP.kg} kg, and dumbbells by what you log. A step set on a lift or in your plan still wins.`
  )}
<div>
<p class="small muted u-m0-0-6_fw600"><span class="hastip" data-tip="Type the weights as they are labelled in your gym. Suggestions show in the app's unit and land on these weights.">Weights Labelled In</span></p>
<div class="ob-units" role="group" aria-label="Your gym's weights are labelled in">${(['lb', 'kg'] as const).map(
    k =>
      html`<button class=${u === k ? 'chip on' : 'chip'} data-act="gymUnit" data-v=${k} aria-pressed=${String(u === k)}>${k}</button>`
  )}</div>
</div>
${
  u !== appU()
    ? html`<p class="small u-m0">Suggestions show in ${appU()}, on the ${u} weights below.</p>
`
    : nothing
} <label class="field">${labelTip('lt-barKg', `Bar Weight (${appU()})`, "Suggested barbell loads are this bar and the plates on hand. A lift's own bar, such as a trap or EZ bar, is set in its exercise editor.")}<input type="text" inputmode="decimal" data-bind="barKg" aria-labelledby="lt-barKg" .value=${fieldValue(fmtWApp(barKg()))}/></label>
<div>
<p class="small muted u-m0-0-6_fw600"><span class="hastip" data-tip="A barbell is loaded with these plates, a pair at a time, so its suggested loads are ones they make. A plate-loaded machine steps by two of the smallest, one a side; a landmine by one. Tap a plate your gym does not have, or add one it has that is not here.">Plates on Hand (${u})</span></p>
<div class="chips" role="group" aria-label="Plates on hand">${[
    ...plates,
    ...CHANGE_PLATES[u === 'kg' ? 'kg' : 'lb'].filter(p => !plates.includes(p)),
    ...on.filter(p => !plates.includes(p) && !CHANGE_PLATES[u === 'kg' ? 'kg' : 'lb'].includes(p))
  ]
    .sort((a, b) => b - a)
    .map(
      p =>
        html`<button class=${on.includes(p) ? 'chip on' : 'chip'} data-act="gymPlate" data-v=${String(p)} aria-pressed=${String(on.includes(p))}>${fmtG(p)}</button>`
    )}</div>
<div class="grid2 u-mt6_aiend">
<label class="field">Another Plate (${u})<input type="text" inputmode="decimal" id="gymPlateNew" placeholder=${lb ? '1.25' : '1'} /></label>
<button class="btn" data-act="gymPlateAdd">Add Plate</button>
</div>
</div>
<div>
<p class="small muted u-m0-0-6_fw600">Dumbbells (${u})</p>
<div class="grid3">
<label class="field">From<input type="text" inputmode="decimal" data-gym="db.lo" .value=${fieldValue(v('lo'))} placeholder=${String(DB_EXAMPLE[u].lo)} /></label>
<label class="field">To<input type="text" inputmode="decimal" data-gym="db.hi" .value=${fieldValue(v('hi'))} placeholder=${String(DB_EXAMPLE[u].hi)} /></label>
<label class="field">Step<input type="text" inputmode="decimal" data-gym="db.st" .value=${fieldValue(v('st'))} placeholder=${String(DB_EXAMPLE[u].st)}/></label>
</div>
<div class="grid2 u-mt6_aiend">
<label class="field">${labelTip(
    'lt-dbFine',
    'Lighter End Steps By',
    `Many racks step smaller at the light end, like ${DB_EXAMPLE.lb.fine} lb up to ${DB_EXAMPLE.lb.fineTo}, or ${DB_EXAMPLE.kg.fine} kg up to ${DB_EXAMPLE.kg.fineTo}. Leave blank if yours doesn't.`
  )}<input type="text" inputmode="decimal" data-gym="db.fine" aria-labelledby="lt-dbFine" .value=${fieldValue(v('fine'))} placeholder=${String(DB_EXAMPLE[u].fine)} /></label>
<label class="field">Up To<input type="text" inputmode="decimal" data-gym="db.fineTo" .value=${fieldValue(v('fineTo'))} placeholder=${String(DB_EXAMPLE[u].fineTo)}/></label>
</div>
<p class=${half ? 'small u-m6-0-0' : 'small muted u-m6-0-0'} id="gymDbList">${
    half
      ? 'Add From, To, and Step to use these.'
      : L
        ? `${L.length} pairs: ${listTxt(L)} ${u}${pair ? '. Add both smaller-step fields to use them.' : ''}`
        : 'Not set: dumbbell steps come from your log.'
  }</p>
</div>
<label class="field">${labelTip('lt-kb', `Kettlebells (${u})`, 'The weights you have, any order, separated by commas')}<input type="text" inputmode="decimal" data-gym="kb" aria-labelledby="lt-kb" .value=${fieldValue(g && g.kb ? g.kb.map(fmtG).join(', ') : '')} placeholder=${lb ? '18, 26, 35, 44, 53' : '8, 12, 16, 20, 24'}/></label> <label class="field">${labelTip(
    'lt-stack',
    `Cable and Machine Stacks Step By (${u})`,
    'The usual step between pins on your cable and machine stacks. A machine that differs gets its own step in its exercise.'
  )}<input type="text" inputmode="decimal" data-gym="stack" aria-labelledby="lt-stack" .value=${fieldValue(g && g.stack ? fmtG(g.stack) : '')} placeholder=${lb ? '5' : '2.5'}/></label> ${g ? html`<button class="btn sm" data-act="gymClear">Clear My Gym</button>` : nothing}`;
}
/* A session in progress takes the new loads on exercises with nothing ticked
   yet; typed loads are never touched (refreshEx, the session's). */
function gymRefresh(): void {
  invalidate();
  const d = state.draft;
  if (d) for (const id of new Set(d.ex.map(b => b.exId))) refreshEx(id);
}
function gymSave(g: Gym): void {
  const c = gymClean({ ...g });
  if (JSON.stringify(c || null) === JSON.stringify(gymOf() || null)) {
    rerenderKeepScroll();
    return;
  }
  act(
    () => {
      if (c) state.settings.gym = c;
      else delete state.settings.gym;
      gymRefresh();
    },
    { core: true, undo: true }
  );
  rerenderKeepScroll();
}
function gymInput(t: HTMLInputElement): void {
  const k = t.dataset.gym || '';
  const v = t.value.trim();
  const g = gymNext();
  if (k === 'kb') {
    g.kb = v ? v.split(/[;,\s]+/).flatMap(x => (numIn(x) == null ? [] : [numIn(x) ?? 0])) : [];
    gymSave(g);
    return;
  }
  if (k === 'stack') {
    const n = numIn(v);
    if (n == null) delete g.stack;
    else g.stack = n;
    gymSave(g);
    return;
  }
  // A dumbbell field's key after its db. (data-gym="db.lo").
  const f = k.slice('db.'.length);
  if (f !== 'lo' && f !== 'hi' && f !== 'st' && f !== 'fine' && f !== 'fineTo') return;
  const d: DbTyped = { ...(dbTyped() || g.db || {}) };
  const n = numIn(v);
  if (n == null) delete d[f];
  else d[f] = n;
  if (!Object.keys(d).length) {
    ui.gymDb = null;
    delete g.db;
    gymSave(g);
    return;
  }
  // A rack: saved. The smaller step needs both its fields; until then the rack is used without it and the typed one stays on screen.
  const rack = asRack(d);
  if (rack && dbListOf(rack)) {
    g.db = rack;
    ui.gymDb = (d.fine == null) !== (d.fineTo == null) ? d : null;
    gymSave(g);
    return;
  }
  // Not a rack yet: keep what was typed on screen only, and take the old rack out of use.
  ui.gymDb = d;
  if (g.db) {
    delete g.db;
    gymSave(g);
  } else rerenderKeepScroll();
}

/* ---------- Effort and Layout ---------- */

function rirSettings(): TemplateResult {
  const s = state.settings;
  const c = calStats();
  // A median miss exists once there is a recent set, the only case it is read in.
  const raw = c.raw ?? 0;
  const sum = !c.n
    ? "No calibration sets yet. Start one from a machine or cable exercise's ⋯ menu."
    : !c.recent
      ? `${c.n} calibration set${c.n === 1 ? '' : 's'}, none in the last ${CAL_WEEKS} weeks.`
      : `${c.recent} recent calibration set${c.recent === 1 ? '' : 's'}: median miss ${raw > 0 ? '+' : ''}${r1(raw)} reps (${raw > 0 ? 'you stop with more left than you call' : raw < 0 ? 'closer to failure than you call' : 'accurate'}). Correction applied: ${c.bias > 0 ? '+' : ''}${c.bias}.`;
  const sc = rirScale();
  /* What RIR is stays on screen here (V): this is where it is decided whether to use it (V, 2026-11-03: the
     text cuts were to override nothing already agreed). */
  return html`<p class="small u-m0"><b>Reps in Reserve</b> (RIR): reps you could still have done. RIR 3 or less is a hard set.</p>
<label class="field">Reps in Reserve<select data-bind="rirMode">
<option value="on" .selected=${live(s.rirMode === 'on')}>On: log RIR and use it as logged</option>
<option value="cal" .selected=${live(s.rirMode === 'cal')}>On, corrected by my calibration sets</option>
<option value="off" .selected=${live(s.rirMode === 'off')}>Off: don't ask, count every working set as hard</option>
</select></label> ${
    s.rirMode === 'off'
      ? nothing
      : html`<label class="field">${labelTip(
          'lt-rirScale',
          'Enter Effort As',
          'How you enter and read effort. Stored as RIR either way (RPE 8 is RIR 2, RPE 8.5 is RIR 1.5), so switching changes nothing logged.'
        )}<select data-bind="rirScale" aria-labelledby="lt-rirScale">
<option value="whole" .selected=${live(sc === 'whole')}>RIR: whole reps, 0 to 5</option>
<option value="half" .selected=${live(sc === 'half')}>RIR: half reps, 0 to 5</option>
<option value="rpe" .selected=${live(sc === 'rpe')}>RPE: 5 to 10 in halves</option>
</select></label>
`
  }${
    s.rirMode === 'off'
      ? nothing
      : html`<label class="check-inline"><input type="checkbox" data-bind="rirAsk" aria-labelledby="lt-rirAsk" .checked=${live(s.rirAsk === true)}/>${labelTip(
          'lt-rirAsk',
          `Open the ${effName()} Picker After Each Set`,
          "Off: tap a set's RIR box to rate it. On: the picker opens by itself after each ticked set."
        )}</label> <label class="check-inline"><input type="checkbox" data-bind="rirHalf" aria-labelledby="lt-rirHalf" .checked=${live(s.rirHalf === true)}/>${labelTip(
          'lt-rirHalf',
          `Count ${halfLbl()} as Half a Set`,
          "Off: a set counts toward your weekly sets at RIR 3 or less. On: a set past RIR 3 counts as half a set, in weekly sets, targets, and the plan. Sets further from failure still do something; half is a rule of thumb. Estimates, PRs, and recovery don't change."
        )}</label>
<p class="small muted hastip u-m4-0-0" data-tip="Leave RIR blank and the app uses your usual RIR on that lift (the middle of your last 12 weeks, once you've rated 3; a rule of thumb). Before that, a blank set counts as hard, and as 0 reps left for estimates, which never inflates a PR. Recovery, calibration, and the light-load check use only RIR you entered.">Skipping RIR on some sets is fine.</p>
`
  }${
    s.rirMode === 'cal' && c.recent < 2
      ? html`<p class="small u-m0"><b>Needs ${CAL_MIN} calibration sets from the last ${CAL_WEEKS} weeks before any correction applies.</b></p>
`
      : nothing
  }
<p class="small hastip u-m4-0-0" data-tip="Off hides RIR: every working set counts as hard, and estimates use reps alone. Corrected shifts RIR you call at 4 or less, 0 included, by your typical miss on calibration sets: at most 2 reps, less while you have few. Compounds and isolation lifts each use their own once they have 2. Your log never changes.">${sum}</p>
`;
}

function layoutSettings(): TemplateResult {
  const h = state.settings.hidden;
  const dflt = DEFAULT_HIDDEN.length === h.length && DEFAULT_HIDDEN.every(k => h.includes(k));
  return html`<p class="small muted u-m0">Tap to show or hide. ${tipButton(
    `Hidden sections are still tracked, and come back where they were. Each time ${APP_NAME} opens, every section starts folded except **Sessions** on **History**. Drag a section by its ⠿ to move it; each tab keeps its order.`,
    'About layout'
  )}</p>
<div class="row"><button class=${dflt ? 'btn sm noted' : 'btn sm'} data-act="layoutDefault" aria-pressed=${String(dflt)} data-tip="The layout a new install starts with: **At a Glance**, **Coach**, and **Body** hidden on **Today**, **Weekly Volume** hidden on **Plan**, and the default order">Default Layout</button><button class="btn sm" data-act="layoutAll" ?disabled=${!h.length}>Show Everything</button><button class="btn sm" data-act="layoutReset" data-tip="Puts the sections on every tab back in their default order. Shown or hidden stays as it is.">Reset Section Order</button></div>
${HIDE_TABS.map(
  ([t, l]) =>
    html`<div class="hide-grp">
<p class="small"><b>${l}</b></p>
<div class="chips">${HIDEABLE.filter(x => x[0] === t).map(([, k, lab]) => {
      const on = !h.includes(t + ':' + k);
      return html`<button class=${on ? 'chip on' : 'chip'} data-act="hideToggle" data-k=${`${t}:${k}`} aria-pressed=${String(on)}>${lab}</button>`;
    })}</div>
</div>
`
)}`;
}

/* ---------- Your data: the account, the sync and the lines about them ---------- */

const inClaude = (): boolean => !!(window.claude && typeof window.claude.use === 'function');

/** The account line: who is signed in, with Sign out and Delete my account, or where the log is and what an account adds. */
function acctPanel(): TemplateResult | typeof nothing {
  const A = AUTH();
  if (!A || inClaude()) return nothing;
  const u = rec(acct.user);
  // Signed in but not syncing: the sign-in could not be used (offline at launch, or refused). Said, with a retry, rather than looking fine.
  const stuck =
    u && !cloud.on
      ? html`<div class="row spread u-mt6">
<p class="small u-m0_cyellow">Not saving to your account right now.</p>
<button class="btn sm" data-act="acctRetry">Try Again</button></div>
`
      : nothing;
  /* Signed out, this one line says where the log is and what an account adds, said once,
     not four times (this panel, the storage line, the privacy line, Backup due). */
  return u
    ? html`<div class="panel" id="acctPanel">
<div class="row spread">
<p class="small u-m0_minw0_owany">Signed in as <b>${typeof u.email === 'string' ? u.email : ''}</b></p>
<button class="btn sm" data-act="acctSignOut">Sign Out</button></div>
${stuck}${
        typeof A.deleteAccount === 'function'
          ? html`<button type="button" class="linkbtn u-mt8_cred" data-act="acctDelete">Delete My Account</button>`
          : nothing
      }</div>
`
    : html`<div class="panel" id="acctPanel">
<p class="small hastip u-m0-0-8" data-tip=${
        isStandalone()
          ? 'Deleting the app from the home screen deletes the log on this phone. An account keeps it, or save a backup file below.'
          : "Clearing this browser's data deletes the log here. An account keeps it, or save a backup file below."
      }><b>Saved on this ${isStandalone() || coarse() ? 'phone' : 'device'} only.</b> Create an account to back it up and use it on any device.</p>
<div class="row"><button class="btn sm primary" data-act="acctOpen" data-mode="signup">Create Account</button><button class="btn sm" data-act="acctOpen" data-mode="signin">Sign In</button></div>
</div>
`;
}

/** Where the log is saved and how the sync stands, with Sync now. */
function syncInfo(): TemplateResult {
  if (!cloud.on)
    return isStandalone()
      ? html`<p class="small hastip u-m0" data-tip="Without an account this app keeps your data on this phone only. Deleting the app from the home screen deletes it too. Sign in to keep a copy in your account, or save a backup file to Files or iCloud Drive; Import brings it back on any device."><b>Saved on this phone.</b> ${
          AUTH() ? 'Sign in to keep it in your account, or export a backup weekly.' : 'Export a backup weekly.'
        }</p>
`
      : AUTH()
        ? html`<p class="small hastip u-m0" data-tip="Everything is saved in this browser only. Clearing its data deletes it. Sign in below to keep a copy in your account, or export a backup."><b>Saved in this browser only.</b> Sign in to keep it in your account, or export a backup.</p>
`
        : html`<p class="small hastip u-m0" data-tip="Your account is used by itself when this page is opened inside Claude while signed in. Until then everything is saved in this browser only."><b>Your account is off in this view.</b> Saved in this browser only.</p>
`;
  const ago = cloud.last ? Math.round((Date.now() - cloud.last) / (MINUTE_S * SECOND_MS)) : null;
  const when =
    ago == null
      ? 'not yet'
      : ago < 1
        ? 'just now'
        : ago < HOUR_MIN
          ? `${ago} min ago`
          : ago < DAY_MIN
            ? `${Math.round(ago / HOUR_MIN)} h ago`
            : fmtDate(iso(new Date(cloud.last ?? 0)));
  /* Offline with a reason is the account refusing, full, too small for a document or asking for a newer build: the
     phone is online and waiting will not help, so it is not said as waiting (the reason follows in red). */
  const refused = cloud.status === 'offline' && !!cloud.err;
  const st =
    cloud.status === 'synced'
      ? html`<span class="tag green">Saved</span>`
      : refused
        ? html`<span class="tag yellow">Not Saving</span>`
        : cloud.status === 'offline'
          ? html`<span class="tag yellow">Waiting to Save</span>`
          : html`<span class="tag blue">Saving</span>`;
  return html`<div class="sync-row">${st}<span class="small muted">Last saved ${when}</span><button class="btn sm" data-act="syncNow">Save Now</button></div>
<p class="small hastip u-m6-0-0" data-tip=${`A new phone or a cleared browser loses nothing: sign in and your log comes back. Deleted items wait in **History**, **Recently Deleted**, for ${TRASH_DAYS} days, and **Undo** in **Settings** covers the last ${UNDO_DAYS} days.`}>${
    refused
      ? 'Saved on this device.'
      : cloud.status === 'offline'
        ? 'Saved on this device. It reaches your account once back online.'
        : cloud.status !== 'synced'
          ? 'Saved on this device. Saving to your account now.'
          : window.claude
            ? 'Saved to your Claude account and this device.'
            : 'Saved to your account and this device.'
  }${cloud.err ? html` <b class="u-cred">${cloud.err}</b>` : nothing}</p>
`;
}

/* Your data's two notes, what the suggestions are (V: a subtle
   notice) and where the log goes, are one short line each, with every word
   they said before and the longer explanation in the i beside them (V,
   2026-11-03: two notes of three lines each read as fine print). */
/** A note in Your data: its bold label, its short words, and the full text behind its i. */
function noteLine(id: string, label: string, words: string, full: string, more: string, about: string): TemplateResult {
  return html`<p class="small muted u-m8-0-0" id=${id}><b>${label}:</b> ${words} ${tipButton(`${full} ${more}`, about)}</p>
`;
}

/** What the suggestions are, said once where people look. */
function safetyLine(): TemplateResult {
  return noteLine(
    'safety',
    'Suggestions',
    'estimates, not medical or coaching advice.',
    'Estimates from your log, not medical or coaching advice. Train within your limits and stop on pain.',
    SAFETY_TXT,
    'About suggestions'
  );
}

/** Where the data lives and what leaves the device, plainly. */
function privacyLine(): TemplateResult {
  const claude = inClaude();
  // The preview's accounts are in the project the app's own checks run on, so the app's promises are not made there.
  if (ENV === 'preview')
    return noteLine(
      'privacy',
      'Privacy',
      'a test version, on a test server.',
      `No ads, no tracking. With an account here, your log is also kept on a test server that ${APP_NAME}'s own checks use, with no backups. The app owner can see it. Nothing here reaches your ${APP_NAME} account.`,
      `Never type your ${APP_NAME} password here. To delete an account made here, ask the app owner.`,
      'About privacy'
    );
  if (!claude && AUTH() && acct.user)
    return noteLine(
      'privacy',
      'Privacy',
      `your log is saved to your ${APP_NAME} account.`,
      `No ads, no tracking. Your log is saved to your ${APP_NAME} account. Only you and the app's owner can see it. Reports you send and app errors go to the app owner.`,
      "It is stored in a Supabase database. Database rules let each account read and write only its own data. The person who runs that database, the app owner, can see stored data and your email address, as with any app without end-to-end encryption. Backups of the database are encrypted and kept for 30 days at most. Your email is used only to sign in and reset your password, and nothing is shared or sold. A new password is checked against known breaches with only the first 5 characters of its hash; the password never leaves the phone. Backup files go only where you save them. An app error sends its version, the screen, the error's own words and the browser, never your log; errors are deleted after 90 days.",
      'About privacy'
    );
  if (!claude && AUTH())
    return noteLine(
      'privacy',
      'Privacy',
      'nothing sent without an account.',
      'No ads, no tracking, and nothing sent without an account. Reports you send go to the app owner.',
      "Opening or updating the app downloads it from GitHub Pages, which, like any website host, sees your IP address; after that it works offline. With an account, your log and email are stored in a Supabase database, readable by your account and by the app owner, with encrypted backups kept for 30 days at most; the email is used only to sign in and reset your password. A new password is checked against known breaches with only the first 5 characters of its hash. Deleting the app or this site's data deletes the copy on this device, so keep a backup file or an account.",
      'About privacy'
    );
  return claude
    ? noteLine(
        'privacy',
        'Privacy',
        'stored with your Claude account.',
        'No ads, no tracking. Your log is stored with your Claude account.',
        'Export and CSV files go only where you save them.',
        'About privacy'
      )
    : noteLine(
        'privacy',
        'Privacy',
        'your log stays on this device.',
        'No account, no ads, no tracking. Your log stays on this device and is sent nowhere. Reports you send go to the app owner.',
        `${APP_NAME} has no server. Opening or updating the app downloads it from GitHub Pages, which, like any website host, sees your IP address; after that it works offline. Backup files go only where you save them. Deleting the app or this site's data deletes your log, so keep a backup file.`,
        'About privacy'
      );
}

/** The line that says a log kept aside for another account is on this phone. */
function asideLine(): TemplateResult | typeof nothing {
  const kept = asideList();
  if (!kept.length) return nothing;
  const words = kept.map(a => `${a.sessions} session${a.sessions === 1 ? '' : 's'}`).join(', ');
  return html`<p class="small u-m8-0-0" id="asideLine"><strong>A log from another account is kept on this phone</strong> (${words}). It is used again when that account signs in here. Erase everything removes it.</p>
`;
}

function dataBody(): TemplateResult {
  const s = state.settings;
  const ap = acctPanel();
  const one = ap !== nothing && !acct.user;
  return html`${ap}${
    one
      ? nothing
      : html`<div class="panel" id="syncInfo" style=${ap !== nothing ? 'margin-top:8px' : nothing}>${syncInfo()}</div>
`
  }${
    canInstallHere()
      ? html`<div class="panel row spread u-mt8" id="installPanel">
<p class="small u-m0_f1n1n180"><b>Install the app.</b> Full screen, offline, one tap from your home screen.</p>
<button class="btn sm primary" data-act="install">${/^ios/.test(installKind()) ? 'Add to Home Screen' : 'Install'}</button></div>
`
      : nothing
  }${
    ENV === 'preview'
      ? html`<div class="panel u-mt8" id="testVersion">
<p class="small u-m0"><b>Test version.</b> It keeps a separate log. To try it on yours, tap <b>Export Backup (.json)</b> in ${APP_NAME}, then restore that file below.</p></div>
`
      : nothing
  }${asideLine()}${privacyLine()}${safetyLine()}${
    backupDue()
      ? html`<p class="callout yellow u-m10-0-0"><b>Backup due.</b> ${s.lastExport ? `Last backup file ${fmtDate(s.lastExport)}.` : 'No backup file yet.'}${cloud.on ? ' Nothing has reached your account this week. Export one below.' : ''}</p>
`
      : nothing
  }${
    logNearFull()
      ? html`<p class="callout yellow u-m10-0-0" id="logNearFull"><b>Your log is near this browser's storage limit.</b> ${cloud.on ? 'Your account keeps it. Export a backup too.' : 'Sign in or export a backup, so nothing is lost when it fills.'}</p>
`
      : nothing
  }${
    device.ok
      ? nothing
      : html`<p class="small u-cred">This browser blocks storage: nothing is kept after a reload unless you sign in.</p>
`
  }${
    unreadableRaw()
      ? html`<div class="panel u-mt8" id="unreadPanel">
<p class="small u-m0-0-6"><strong>A save on this device could not be read</strong> by this build, and was kept aside. Restore tries it again, which a later build may read; Show its text to copy it out.</p>
<div class="row"><button class="btn sm primary" data-act="unreadRestore">Restore It</button><button class="btn sm" data-act="unreadShow">Show Its Text</button><button class="btn sm" data-act="unreadForget">Forget It</button></div>
</div>
`
      : nothing
  }
<div class="card stack">
<div class="row"><button class="btn primary" data-act="export" data-tip="The backup: restores everything, on any device">Export Backup (.json)</button><button class="btn" data-act="showBackup" data-tip="The same backup as text, to copy somewhere safe">Show Backup Text</button><button class="btn" data-act="exportCsv" data-tip="One row per set for spreadsheets. **Import Workouts** reads it back, but it is not a full backup: routines and settings are not in it.">Export Sets (.csv)</button></div>
<button class="btn" data-act="impOpen" data-tip="Adds sessions from notes, a spreadsheet, or an export from another app. You check everything before it is saved.">Import Workouts</button> <label class="field">Restore a Backup File (Replaces Everything)<input type="file" accept=".json,application/json" id="importFile"/></label> <button class="btn" data-act="pasteImport">Paste Backup Text Instead</button>
<div class="row"><button class="btn" data-act="undo" ?disabled=${!undoStack.length} data-tip=${`Takes back changes that offered Undo, newest first, from the last ${UNDO_DAYS} days, even after the app was closed. Deleted sessions, cardio, and routines also wait in **History** for ${TRASH_DAYS} days.`}>${undoLabel()}</button></div>
</div>
`;
}

/* ---------- the screen ---------- */

/** Measurements: units, the bodyweight goal and the weigh-in reminder. */
function measurementsBody(s: Settings): TemplateResult {
  return html`<div class="card stack">
<label class="field">Units<select data-bind="unit">
<option value="lb" .selected=${live(s.unit === 'lb')}>lb and Inches</option>
<option value="kg" .selected=${live(s.unit === 'kg')}>kg and cm</option>
</select></label>
<div class="grid2 one-narrow">
<label class="field">${labelTip(
    'lt-bwGoalPct',
    'Bodyweight Goal (%/wk)',
    'Compared with your 7-day-average bodyweight trend on **Stats**. Leave blank to track without a target.'
  )}<input type="text" inputmode="decimal" data-bind="bwGoalPct" aria-labelledby="lt-bwGoalPct" .value=${fieldValue(s.bwGoalPct == null ? '' : String(s.bwGoalPct))} placeholder="e.g. 0.3 or -0.5"/></label> <label class="field">${labelTip(
    'lt-bwEvery',
    'Weigh-In Reminder',
    'A card on **Today** asks for your bodyweight when the last weigh-in is this old. Pull-ups, dips, and other bodyweight lifts use your latest weigh-in.'
  )}<select data-bind="bwEvery" aria-labelledby="lt-bwEvery">${BW_EVERY.map(
    ([v, l]) => html`<option value=${String(v)} .selected=${live(bwEvery() === v)}>${l}</option>
`
  )}</select></label>
</div>
${bwSettings()}
</div>
`;
}

/** Appearance: the theme, the style, and the accent colour, which a style other than Standard brings its own of. */
function appearanceBody(s: Settings): TemplateResult {
  return html`<div class="card stack">
<label class="field">Theme<select data-bind="theme">
<option value="system" .selected=${live(s.theme === 'system')}>Match device</option>
<option value="dark" .selected=${live(s.theme === 'dark')}>Dark</option>
<option value="light" .selected=${live(s.theme === 'light')}>Light</option>
</select></label>
<label class="field">Style<select data-bind="style">
<option value="" .selected=${live(!styleNow(s))}>Standard</option>
${STYLES.map(([k, l]) => html`<option value=${k} .selected=${live(s.style === k)}>${l}</option>`)}
</select></label>
${
  styleNow(s)
    ? nothing
    : html`<div>
<p class="small muted u-m0-0-6_fw600">Accent Colour</p>
<div class="chips" role="group" aria-label="Accent colour">${ACCENTS.map(
        ([k, l]) =>
          html`<button class=${(s.accent || ACCENT0) === k ? 'chip acc on' : 'chip acc'} data-act="accent" data-v=${k} aria-pressed=${String((s.accent || ACCENT0) === k)}><i class=${`sw sw-${k}`} aria-hidden="true"></i>${l}</button>`
      )}</div>
</div>`
}
</div>
`;
}

/** What Appearance's header says after the theme: the style's name, or with Standard the accent's. */
function lookWord(s: Settings): string {
  const st = styleNow(s);
  return (st || ACCENTS.find(([k]) => k === (s.accent || ACCENT0)) || ['', ''])[1].toLowerCase();
}

/** Rest timer and logging: the timer, auto-mark, loads filled in, how Today starts, adjusting the next sets and keeping the screen on. */
function timerBody(s: Settings): TemplateResult {
  return html` <div class="card stack">
<label class="field">${labelTip(
    'lt-timerMode',
    'Rest Timer',
    'Auto starts the timer when a set is marked done. Manual starts it from Rest on the exercise.'
  )}<select data-bind="timerMode" aria-labelledby="lt-timerMode">
<option value="auto" .selected=${live(s.timerMode === 'auto')}>Auto, after each set</option>
<option value="manual" .selected=${live(s.timerMode === 'manual')}>Manual, from Rest</option>
<option value="off" .selected=${live(s.timerMode === 'off')}>Off</option>
</select></label> <label class="check-inline"><input type="checkbox" data-bind="timerSound" .checked=${live(!!s.timerSound)} ?disabled=${s.timerMode === 'off'}/>Sound and Vibration When Rest Ends</label> <label class="check-inline"><input type="checkbox" data-bind="timerCompact" aria-labelledby="lt-timerCompact" .checked=${live(!!s.timerCompact)} ?disabled=${s.timerMode === 'off'}/>${labelTip(
    'lt-timerCompact',
    'Compact Timer',
    'A small pill in the corner instead of the rest card above the tabs'
  )}</label> <label class="check-inline"><input type="checkbox" data-bind="autoDone" aria-labelledby="lt-autoDone" .checked=${live(!!s.autoDone)}/>${labelTip(
    'lt-autoDone',
    'Auto-Mark a Set Done After Its Reps',
    'A mistyped rep count is then saved without a tap to confirm, so check the row. A tap on the checkmark right after only confirms it; tap again to undo.'
  )}</label> <label class="field">${labelTip(
    'lt-todayStart',
    'Today Starts With',
    "Blank: **Today** opens on an empty session and you add exercises as you go. Your plan's day is a tap away, and each exercise still gets a suggested weight."
  )}<select data-bind="todayStart" aria-labelledby="lt-todayStart">
<option value="plan" .selected=${live(s.todayStart !== 'free')}>My plan's day</option>
<option value="free" .selected=${live(s.todayStart === 'free')}>A blank session (freestyle)</option>
</select></label> <label class="check-inline"><input type="checkbox" data-bind="autoAdj" aria-labelledby="lt-autoAdj" .checked=${live(adjOn())} ?disabled=${!pushes()}/>${labelTip(
    'lt-autoAdj',
    'Adjust the Next Sets from the Last One',
    `After a set clearly easier or harder than planned, that exercise's other sets move up or down, unless you typed their weight. A line says why; **Keep** puts them back. Up: ${rirOff() ? '' : '2+ reps in reserve over target, or '}2+ past the range. Down: 2+ under the range. A rep or two lost per set is normal. Not while **Push Me to Progress** is off.`
  )}</label> <label class="check-inline"><input type="checkbox" data-bind="wakeLock" aria-labelledby="lt-wakeLock" .checked=${live(!!s.wakeLock)}/>${labelTip(
    'lt-wakeLock',
    'Keep the Screen Awake During a Session',
    'A locked phone pauses this page, so the rest alert cannot sound until you unlock. Keeping the screen on avoids that, at some battery cost.'
  )}</label> <label class="check-inline"><input type="checkbox" data-bind="askedShow" aria-labelledby="lt-askedShow" .checked=${live(!!s.askedShow)}/>${labelTip(
    'lt-askedShow',
    'In History, Show What the App Asked for Each Set',
    'Each set you tick keeps the weight and reps the app asked for it then. With this on, **History** lists them under what you did.'
  )}</label>
</div>
`;
}

/** Weekly set targets: each muscle's minimum and maximum, or tracked only, and Default targets. */
function bandsBody(s: Settings): TemplateResult {
  return html`${howText(
    'bands',
    'Hard sets a week: direct work 1, helpers 0.5. Major muscles: 10 to 20 fits the studies. Glutes, rear delts, calves, and abs start lower (a rule of thumb: compounds work them too). Others get one with **Set a Target**, or by raising it in **Your Training** (not serratus, rotator cuff, neck, or tibialis). **Default Targets** resets all.'
  )}
<div class="card">
<table class="t">
<tbody>
<tr>
<th>Muscle</th>
<th class="r">Min</th>
<th class="r">Max</th>
</tr>
${MUSCLES.map(([k, l]) =>
  /* A muscle with no target offers one; one the lifter gave a
     target (not by default and not raised, which Your Training does) can go
     back to tracked only. */
  !hasTarget(k)
    ? html`<tr>
<td>${l}</td>
<td class="r" colspan="2"><span class="small muted">Tracked only</span> <button type="button" class="btn sm" data-act="tgtSet" data-m=${k}>Set a Target</button></td>
</tr>
`
    : html`<tr>
<td>${l}${TARGETED.has(k) || (prof().focus || []).includes(k) ? nothing : html`<br><button type="button" class="linkbtn tall" data-act="tgtOff" data-m=${k}>Track Only</button>`}</td>
<td class="r"><input class="u-w70" type="text" inputmode="numeric" aria-label=${`${l} minimum hard sets a week`} data-band=${k} data-bi="0" .value=${fieldValue(String(s.bands[k][0]))}/></td>
<td class="r"><input class="u-w70" type="text" inputmode="numeric" aria-label=${`${l} maximum hard sets a week`} data-band=${k} data-bi="1" .value=${fieldValue(String(s.bands[k][1]))}/></td>
</tr>
`
)}</tbody>
</table>
<div class="row u-mt8"><button class="btn sm" data-act="bandsDefault" ?disabled=${
    MK.every(m => {
      const d = defBand(m);
      return s.bands[m][0] === d[0] && s.bands[m][1] === d[1];
    }) &&
    !s.bandsFit &&
    !s.ownTargets
  }>Default Targets</button></div>
</div>
`;
}

/** Help: the Guide, Report a problem and, for the reader of reports, their inbox. */
function helpBody(): TemplateResult {
  return html`<div class="card stack">
<div class="row"><button class="btn" data-act="guideOpen">Guide</button><button class="btn" data-act="fbOpen" data-cat="bug" data-tip="Also for a question or a suggestion: the sheet asks which">Report a Problem</button>${acct.reader && FB() ? html`<button class="btn" data-act="fbInbox">Reports Inbox</button>` : nothing}</div>
</div>
`;
}

/** More: demo data, the version alone with Diagnostics behind a tap (the account, the errors logged, the rows' check,
    the timing this visit, Copy Diagnostics), the licenses in the installed app, and Erase everything. */
function moreBody(hasDemo: boolean): TemplateResult {
  return html`<div class="card stack">
<div>
<p class="small u-m0-0-6"><b>Demo Data</b> ${tipButton(
    `${DEMO_WEEKS} weeks of generated sessions to preview **Today** and **Stats**. Everything demo is tagged and removed in one tap; your real logs are untouched.`,
    'About demo data'
  )}</p>
<div class="row">${
    hasDemo
      ? html`<button class="btn" data-act="demoClear">Clear Demo Data</button>`
      : html`<button class="btn" data-act="demoLoad">Load Demo Data</button>`
  }</div>
</div>
<div>
<p class="small u-m0-0-6"><b>Version</b> ${DISPLAY_VERSION}</p>
<p class="small muted u-m0-0-6">${COPYRIGHT}</p>
${diagBody()}${
    window.IRONLOG_APP
      ? html`<p class="small u-m8-0-0"><a href="LICENSES.txt" target="_blank" rel="noopener" class="u-diflex_aicenter_minh44">Open-Source Licenses</a></p>
`
      : nothing
  }</div>
<div><button class="btn danger" data-act="resetAll">Erase Everything</button></div>
</div>
`;
}

/** The names the timing line gives each part timed, in its order. */
const TIMED_SAID: readonly (readonly [TimedPart, string])[] = [
  ['start', 'start'],
  ['today', 'Today'],
  ['workout', 'workout'],
  ['stats', 'Stats'],
  ['sync', 'last account step']
];

/** Diagnostics, behind a tap under the version (V: the version alone on show): what a problem report needs. */
function diagBody(): TemplateResult {
  const rows = rowsDiag();
  // The errors said here are faults: a request the network did not carry is said by the save state and tried again,
  // and its line stays in the log, for Copy diagnostics and a problem report.
  // Read by the app's own words: what a server said beside them (" (server: ...)", storage.ts log) is not the network.
  const faults = logBuf.filter(x => !noSignalSaid(x.m.split(' (server: ')[0] ?? x.m));
  const t = timings();
  const said = TIMED_SAID.filter(([k]) => t[k] != null).map(([k, w]) => `${w} ${t[k]} ms`);
  return html`<details class="subsec" id="diag"><summary>Diagnostics</summary><div class="sec-b stack">
<p class="small u-m0">Build ${APP_VERSION} · account ${cloud.on ? ACCOUNT_WORD[cloud.status] : 'off'} · ${faults.length ? `${faults.length} logged error${faults.length === 1 ? '' : 's'}` : 'no errors logged'}</p>
${said.length ? html`<p class="small muted u-m0" id="timingLine">Timing this visit: ${said.join(' · ')}</p>` : nothing}
${
  rows
    ? html`<p class="small muted u-m0-0-6" id="rowsLine">${rows.line}</p>
`
    : nothing
}${
    faults.length
      ? html`<ul class="clist">${faults
          .slice(-LOG_SHOWN)
          .reverse()
          .map(
            x =>
              html`<li><span class="small"><b>${x.a}</b> ${x.m}${x.n ? ` (${x.n} times)` : ''}</span><span class="small muted">${stampShort(x.t)}</span></li>
`
          )}</ul>
`
      : nothing
  }<div class="row"><button class="btn sm" data-act="diagCopy">Copy Diagnostics</button>${faults.length ? html`<button class="btn sm" data-act="diagClear">Clear Log</button>` : nothing}</div>
</div></details>
`;
}

/** Settings, as a template of the log and `ui`. */
export function viewSettings(): TemplateResult {
  const s = state.settings;
  const hasDemo = state.sessions.some(x => x.demo) || state.bodyweights.some(x => x.demo);
  // Each group folds (for this visit) and moves (its order is saved).
  const G = (
    k: string,
    title: string,
    sub: string,
    body: TemplateResult,
    help?: string,
    id?: string
  ): readonly [string, TemplateResult] =>
    [k, section({ sk: 'settings:' + k, key: k, title, sub, help, body, id })] as const;
  const kick = ENV === 'preview' ? `${PREVIEW_NAME} ${VERSION_LINE}` : '';
  const meta = cloud.on
    ? window.claude
      ? 'Saved to your Claude account and this device'
      : 'Saved to your account and on this device'
    : 'Saved on this device';
  const list = [
    G(
      'profile',
      'Your Training',
      profSub(),
      html`<div class="card stack">${profSettings()}</div>
`
    ),
    /* Measurements and Appearance (a tester's idea): what was one General section, its key kept for Measurements so a saved
       order and fold stay with the units, and Appearance new beside it (orderKeys slots a new key after the one
       before it in code). */
    G('general', 'Measurements', `${s.unit === 'kg' ? 'kg, cm' : 'lb, in'}`, measurementsBody(s)),
    G('look', 'Appearance', `${s.theme === 'system' ? 'device theme' : s.theme} · ${lookWord(s)}`, appearanceBody(s)),
    G(
      'gym',
      'Your Gym',
      gymSub(),
      html`<div class="card stack">${gymSettings()}</div>
`,
      'gym'
    ),
    G('timer', 'Rest Timer and Logging', s.timerMode === 'off' ? 'timer off' : s.timerMode + ' timer', timerBody(s)),
    G(
      'rir',
      'Effort (RIR)',
      { on: 'on', cal: 'corrected', off: 'off' }[s.rirMode],
      html`<div class="card stack">${rirSettings()}</div>
`
    ),
    G(
      'layout',
      'Layout',
      s.hidden.length ? `${s.hidden.length} hidden` : 'everything shown',
      html`<div class="card stack">${layoutSettings()}</div>
`
    ),
    G('bands', 'Weekly Set Targets', '', bandsBody(s), 'bands'),
    G(
      'data',
      'Your Data',
      cloud.on ? (cloud.status === 'synced' ? 'synced' : 'syncing') : 'this device only',
      dataBody(),
      '',
      'dataSec'
    ),
    G('help', 'Help', 'Guide, report a problem', helpBody()),
    // Demo data, Diagnostics and Erase everything (V): one group at the bottom, not three in front of everyday settings.
    G('more', 'More', hasDemo ? 'demo data loaded' : 'demo data, version, erase', moreBody(hasDemo))
  ];
  return html`${pageTitle(kick, 'Settings', meta)}${repeat(
    placed('settings', list),
    x => x[0],
    x => x[1]
  )}${tabFoot('settings')}`;
}

/** Draws Settings' sync line again where it is on screen (fx.syncLine, from the sync): Settings is drawn again in place, nothing else, so a sheet open over it and a field being typed in are left as they are. */
export function settingsSyncLine(): void {
  const v = document.getElementById('view');
  if (v && ui.tab === 'settings' && document.getElementById('syncInfo')) drawScreen(v, viewSettings());
}

/* ---------- what Settings does ---------- */

/* The one way the priority muscles change. The raised ones move the app's own weekly targets, never a typed one, and
   Undo puts back each target this moved that still reads what it was moved to (a merge would lose them when a target
   is typed in between). */
/** Sets the priority muscles and the ones among them whose weekly target is raised (`up`, the one just raised), and says what moved. */
function setPriority(pri: readonly MuscleKey[], focus: readonly string[], up?: MuscleKey): void {
  const s = state.settings;
  const old = prof();
  const was = { pri: s.priorities.slice(), profile: s.profile };
  const np = profClean({ ...old, focus: [...focus] });
  let moved: ReturnType<typeof profMoveBands> = {};
  act(
    () => {
      s.priorities = MK.filter(m => pri.includes(m));
      if (np) s.profile = np;
      else delete s.profile;
      moved = profMoveBands(old, np || {});
    },
    {
      core: true,
      undo: (): boolean => {
        state.settings.priorities = was.pri;
        if (was.profile) state.settings.profile = was.profile;
        else delete state.settings.profile;
        const b = state.settings.bands;
        for (const m of MK) {
          const x = moved[m];
          if (x && b[m][0] === x[1][0] && b[m][1] === x[1][1]) b[m] = [x[0][0], x[0][1]];
        }
        return true;
      }
    }
  );
  rerenderKeepScroll();
  const n = Object.keys(moved).length;
  // A raised muscle whose own target was typed keeps it; said, rather than nothing.
  if (up && !moved[up]) sayWith(n > 0 ? 'ownTargetKeptUndo' : 'ownTargetKept', { muscle: ML[up] });
  else if (n) sayWith('targetsMoved', { n });
}

/** The element a tap came from, as the page's dispatch hands it (data-act). */
type Tap = { dataset: DOMStringMap };

/** Settings' actions, by the data-act their buttons carry; the page's action table takes them in. */
export const SETTINGS_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  accent(t) {
    const v = t.dataset.v;
    const a =
      v === 'blue' || v === 'volt' || v === 'ember' || v === 'pink' || v === 'violet' || v === 'cyan' || v === 'red'
        ? v
        : null;
    if (!a || !ACCENTS.some(([k]) => k === a)) return;
    act(
      () => {
        if (a === ACCENT0) delete state.settings.accent;
        else state.settings.accent = a;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  prio(t) {
    const k = t.dataset.m;
    const m = MK.find(x => x === k);
    if (!m) return;
    const p = priority();
    const f = prof().focus || [];
    if (p.includes(m))
      setPriority(
        p.filter(x => x !== m),
        f.filter(x => x !== m)
      );
    else setPriority([...p, m], f);
  },
  // A priority muscle's weekly target raised, or put back: a second yes, since it moves the other muscles' targets too.
  prioRaise(t) {
    const m = MK.find(x => x === t.dataset.m);
    if (!m || !priority().includes(m)) return;
    const f = prof().focus || [];
    if (f.includes(m))
      setPriority(
        priority(),
        f.filter(x => x !== m)
      );
    else if (f.length >= FOCUS_MAX) sayWith('focusMost', { most: upFirst(numWord(FOCUS_MAX)) });
    else setPriority(priority(), [...f, m], m);
  },
  hideToggle(t) {
    const k = t.dataset.k || '';
    if (!HIDEABLE_KEYS.has(k)) return;
    act(
      () => {
        const h = state.settings.hidden;
        state.settings.hidden = h.includes(k) ? h.filter(x => x !== k) : [...h, k];
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  layoutDefault() {
    act(
      () => {
        state.settings.hidden = DEFAULT_HIDDEN.slice();
        state.settings.secOrder = defaultOrder();
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    say('layoutDefault');
  },
  layoutAll() {
    act(
      () => {
        state.settings.hidden = [];
      },
      { core: true }
    );
    rerenderKeepScroll();
    say('sectionsShown');
  },
  layoutReset() {
    act(
      () => {
        state.settings.secOrder = defaultOrder();
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    say('orderReset');
  },
  gymUnit(t) {
    const v: 'lb' | 'kg' = t.dataset.v === 'kg' ? 'kg' : 'lb';
    if (v === gymUnit()) return;
    const go = (): void => {
      ui.gymDb = null;
      ui.gymU = v;
      if (gymOf())
        act(
          () => {
            delete state.settings.gym;
            gymRefresh();
          },
          { core: true, undo: true }
        );
      rerenderKeepScroll();
    };
    // Weights typed in one unit mean nothing in the other, so they are cleared, with Undo, rather than converted to odd numbers.
    if (gymOf() || ui.gymDb)
      confirmBox(
        `Switch to ${v}?`,
        `The weights typed here are in ${gymUnit()} and are cleared. Type them again in ${v}.`,
        `Switch to ${v}`,
        () => {
          go();
          sayWith('gymIn', { unit: v });
        }
      );
    else go();
  },
  /* A plate tapped: a usual one turns on or off; one the lifter added goes (an added plate has no off state to
     keep, and adding it again is one tap). Every usual plate and nothing else is the default, stored as no list. */
  gymPlate(t) {
    const g = gymNext();
    const all = usualPlates(g.u);
    const v = +(t.dataset.v || '');
    const had = Array.isArray(g.plates) ? g.plates.slice() : all.slice();
    const on = had.includes(v) ? had.filter(x => x !== v) : [...had, v];
    if (!on.length) {
      say('keepOnePlate');
      return;
    }
    if (on.length === all.length && all.every(x => on.includes(x))) delete g.plates;
    else g.plates = on.sort((a, b) => b - a);
    gymSave(g);
  },
  /* A plate the usual list does not have (V 2026-11-07: "at other gyms there might be just standard one KG
     plates"), typed as it is labelled, in the gym's unit. */
  gymPlateAdd() {
    const el = document.getElementById('gymPlateNew');
    const v = el instanceof HTMLInputElement ? numIn(el.value.trim()) : null;
    const g = gymNext();
    if (v == null || !plateOk(g.u, v)) {
      sayWith('plateWeight', { most: `${fmtG(PLATE_MAX[g.u])} ${g.u}` });
      return;
    }
    const had = Array.isArray(g.plates) ? g.plates.slice() : usualPlates(g.u);
    if (had.some(x => Math.abs(x - v) < EPS_SAME)) {
      say('plateTwice');
      return;
    }
    if (had.length >= PLATES_MOST) {
      sayWith('platesMost', { most: PLATES_MOST });
      return;
    }
    g.plates = [...had, v].sort((a, b) => b - a);
    gymSave(g);
  },
  gymClear() {
    ui.gymDb = null;
    act(
      () => {
        delete state.settings.gym;
        gymRefresh();
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('gymCleared', { lb: DEFAULT_STEP.lb, kg: DEFAULT_STEP.kg });
  },
  // Your training: a tap on a choice sets it, a tap on the one set clears it.
  profSet(t) {
    const k = t.dataset.k;
    const raw = t.dataset.v || '';
    const p: Profile = { ...prof() };
    if (k === 'goal' || k === 'exp') {
      if (p[k] === raw) delete p[k];
      else p[k] = raw;
    } else if (k === 'days') {
      if (p.days === +raw) delete p.days;
      else p.days = +raw;
    } else return;
    const np = profClean({ ...p });
    const was = state.settings.profile;
    act(
      () => {
        if (np) state.settings.profile = np;
        else delete state.settings.profile;
      },
      {
        core: true,
        undo: (): boolean => {
          if (was) state.settings.profile = was;
          else delete state.settings.profile;
          return true;
        }
      }
    );
    rerenderKeepScroll();
  },
  profApply() {
    const R = activeRoutine();
    const list = profApplyList(R);
    if (!list.length) return;
    confirmBox(
      `Apply to ${R.name}?`,
      `${list.length} exercise${list.length === 1 ? '' : 's'}. ${profApplyWhat()} Sets and exercises stay as they are.`,
      'Apply',
      () => {
        const now = activeRoutine();
        let n = 0;
        const done = act(
          () => {
            const L = profApplyList(now);
            n = L.length;
            for (const x of L) {
              Object.assign(x.it, x.ch);
              syncDraftPlan({ r: now, di: x.di, it: x.it });
            }
          },
          { core: true, check: () => !!now && now.id === R.id, undo: true }
        );
        if (!done) return;
        rerenderKeepScroll();
        sayWith('routineUpdated', { name: now.name, n });
      }
    );
  },
  // Weekly set targets back to the defaults, with Your training's focus; typed ones, those given with Set a target and a first-run fit go.
  bandsDefault() {
    const b = state.settings.bands;
    const fit = state.settings.bandsFit ? { ...state.settings.bandsFit } : null;
    const own = state.settings.ownTargets ? [...state.settings.ownTargets] : null;
    const moved: Partial<Record<MuscleKey, [[number, number], [number, number]]>> = {};
    for (const m of MK) {
      const d = defBand(m);
      if (b[m][0] !== d[0] || b[m][1] !== d[1])
        moved[m] = [
          [b[m][0], b[m][1]],
          [d[0], d[1]]
        ];
    }
    // Undo puts back the floors and each target that still reads the default it was set to (a merge would keep the floors and lose the targets).
    act(
      () => {
        for (const m of MK) {
          const x = moved[m];
          if (x) b[m] = [x[1][0], x[1][1]];
        }
        delete state.settings.bandsFit;
        delete state.settings.ownTargets;
      },
      {
        core: true,
        undo: (): boolean => {
          if (fit) state.settings.bandsFit = fit;
          else delete state.settings.bandsFit;
          if (own) state.settings.ownTargets = own;
          for (const m of MK) {
            const x = moved[m];
            if (x && b[m][0] === x[1][0] && b[m][1] === x[1][1]) b[m] = [x[0][0], x[0][1]];
          }
          return true;
        }
      }
    );
    rerenderKeepScroll();
    say('targetsDefault');
  },
  // A muscle with no target given one: its numbers as they stand, now counted.
  tgtSet(t) {
    const m = MK.find(x => x === t.dataset.m);
    if (!m || hasTarget(m)) return;
    act(
      () => {
        const o = state.settings.ownTargets || [];
        state.settings.ownTargets = MK.filter(x => x === m || o.includes(x));
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  // A target the lifter gave taken off: tracked only again, its numbers the app's, with an Undo step.
  tgtOff(t) {
    const m = MK.find(x => x === t.dataset.m);
    if (!m || TARGETED.has(m) || (prof().focus || []).includes(m)) return;
    act(
      () => {
        const o = (state.settings.ownTargets || []).filter(x => x !== m);
        if (o.length) state.settings.ownTargets = o;
        else delete state.settings.ownTargets;
        const a = appBand(m);
        state.settings.bands[m] = [a[0], a[1]];
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('trackedOnly', { muscle: ML[m] });
  },
  unreadForget() {
    confirmBox(
      'Forget the save kept aside?',
      'It is deleted for good. Export or copy it first to keep a copy.',
      'Forget It',
      () => {
        unreadForget();
        rerenderKeepScroll();
        say('forgotten');
      },
      true
    );
  },
  diagClear() {
    logClear();
    rerenderKeepScroll();
    say('logCleared');
  },
  syncNow() {
    if (!cloud.on) return;
    cloud.retry = 0;
    setCloud('connecting');
    void cq(cloudPull).then(() => {
      if (cloud.status === 'synced') say('savedToAccount');
    });
  },
  demoClear() {
    act(
      () => {
        stripDemo(state);
        demoRestore();
      },
      { undo: true }
    );
    render();
    say('demoCleared');
  },
  resetAll() {
    if (!parkSettle()) return;
    confirmBox(
      'Erase everything?',
      `All routines, sessions, custom exercises, and body data will be deleted${cloud.on ? ' on this phone and in your account' : ' on this device'}.\n\nPictures on this phone go too, and **Undo** does not bring them back. Export a backup first to keep a copy.`,
      'Erase Everything',
      () => {
        act(
          () => {
            setState(normalize(null));
            if (!cloud.on) cloudStop(true);
            asideClear();
            unreadForget();
          },
          { undo: true, whole: true }
        );
        // Pictures are not part of the log Undo keeps, so they go at once, as the question says. The profile photo
        // with them: from the account too while it syncs, as the cloud copy of the log goes, else from this phone.
        picsClear().catch((e: unknown) => {
          log('pics-clear', e);
        });
        if (cloud.on) {
          photoRemove();
          photoSyncSoon();
        } else photoForget();
        setSaveState();
        ui.tab = 'today';
        render();
        say('everythingErased');
      },
      true
    );
  }
};

/* ---------- Settings' fields ---------- */

/** What a field holds on change: a box's tick, or the text or option picked. */
const checked = (t: Field): boolean => t instanceof HTMLInputElement && t.checked;

/** Settings' fields, by the data-bind they carry, read on change; each change to a setting goes through `act`, with no Undo step (an edit) unless it says. */
export const SETTINGS_BINDS: Readonly<Record<string, (t: Field) => void>> = {
  unit(t) {
    const u = t.value === 'kg' ? 'kg' : 'lb';
    act(
      () => {
        state.settings.unit = u;
      },
      { core: true }
    );
    unitWords();
    render();
  },
  theme(t) {
    const v = t.value;
    if (v !== 'system' && v !== 'dark' && v !== 'light') return;
    act(
      () => {
        state.settings.theme = v;
      },
      { core: true }
    );
    render();
  },
  style(t) {
    const v = STYLES.find(([k]) => k === t.value);
    act(
      () => {
        // Standard removes the style, so the accent stored under it shows again as it was.
        if (v) state.settings.style = v[0];
        else delete state.settings.style;
      },
      { core: true }
    );
    render();
  },
  rirMode(t) {
    const v = t.value === 'off' || t.value === 'cal' ? t.value : 'on';
    act(
      () => {
        state.settings.rirMode = v;
      },
      { core: true }
    );
    rerenderKeepScroll();
    say(v === 'off' ? 'rirModeOff' : v === 'cal' ? 'rirModeCal' : 'rirModeOn');
  },
  rirScale(t) {
    const v = t.value;
    act(
      () => {
        if (v === 'half' || v === 'rpe') state.settings.rirScale = v;
        else delete state.settings.rirScale;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  rirAsk(t) {
    const on = checked(t);
    act(
      () => {
        if (on) state.settings.rirAsk = true;
        else delete state.settings.rirAsk;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  rirHalf(t) {
    const on = checked(t);
    act(
      () => {
        if (on) state.settings.rirHalf = true;
        else delete state.settings.rirHalf;
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    if (on) sayWith('halfCounts', { label: halfLbl() });
    else
      sayWith('onlyHardCounts', {
        effort: `${effName()} ${effShow(HARD_RIR)} ${rirScale() === 'rpe' ? 'or more' : 'or less'}`
      });
  },
  timerMode(t) {
    const v = t.value === 'manual' || t.value === 'off' ? t.value : 'auto';
    act(
      () => {
        state.settings.timerMode = v;
      },
      { core: true }
    );
    if (v === 'off') stopTimer();
    rerenderKeepScroll();
  },
  timerSound(t) {
    const on = checked(t);
    act(
      () => {
        state.settings.timerSound = on;
      },
      { core: true }
    );
    if (on) primeAudio();
  },
  timerCompact(t) {
    const on = checked(t);
    act(
      () => {
        state.settings.timerCompact = on;
      },
      { core: true }
    );
    timerRefresh();
  },
  autoDone(t) {
    const on = checked(t);
    act(
      () => {
        state.settings.autoDone = on;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  weekFrom(t) {
    const v = +t.value;
    act(
      () => {
        const w = weekFromOf(v);
        if (w) state.settings.weekFrom = w;
        else delete state.settings.weekFrom;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  bwEvery(t) {
    const v = +t.value;
    act(
      () => {
        const k = bwEveryKept(v);
        if (k !== undefined) state.settings.bwEvery = k;
        else delete state.settings.bwEvery;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  todayStart(t) {
    const free = t.value === 'free';
    act(
      () => {
        if (free) state.settings.todayStart = 'free';
        else delete state.settings.todayStart;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  autoAdj(t) {
    const on = checked(t);
    act(
      () => {
        if (on) delete state.settings.autoAdj;
        else state.settings.autoAdj = false;
      },
      { core: true }
    );
  },
  push(t) {
    const on = checked(t);
    act(
      () => {
        if (on) delete state.settings.push;
        else state.settings.push = false;
        holdsChanged();
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  askedShow(t) {
    const on = checked(t);
    act(
      () => {
        if (on) state.settings.askedShow = true;
        else delete state.settings.askedShow;
      },
      { core: true }
    );
  },
  wakeLock(t) {
    const on = checked(t);
    act(
      () => {
        state.settings.wakeLock = on;
      },
      { core: true }
    );
    if (on && state.draft) wakeOn();
    else if (!on) wakeOff();
  },
  timeBudget(t) {
    const n = numIn(t.value);
    act(
      () => {
        state.settings.timeBudget =
          n == null || n < LIMITS.budgetMin[0] ? null : Math.min(Math.round(n), LIMITS.budgetMin[1]);
      },
      { core: true }
    );
  },
  barKg(t) {
    const n = numIn(t.value);
    act(
      () => {
        // Within the bar's bound in kilograms, the one a save keeps, not 110 in lb and 50 in kg as typed (typedBoundIn).
        state.settings.barKg = n == null || n <= 0 ? null : typedBoundApp(n, LIMITS.barKg);
        // Kept with the unit its field shows it in, the app's.
        if (state.settings.barKg != null) state.settings.barU = appU();
        else delete state.settings.barU;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  bwGoalPct(t) {
    const n = numIn(t.value);
    act(
      () => {
        state.settings.bwGoalPct = n == null ? null : Math.min(Math.max(n, -LIMITS.bwRatePct), LIMITS.bwRatePct);
      },
      { core: true }
    );
  }
};

/** A weekly set target typed (data-band, on input): the number, in halves from 0 to LIMITS.weeklySets, saved once the typing pauses. */
export function bandInput(t: Field): void {
  const m = MK.find(x => x === t.dataset.band);
  const n = numIn(t.value);
  if (!m || n == null) return;
  const i = t.dataset.bi === '1' ? 1 : 0;
  act(
    () => {
      state.settings.bands[m][i] = Math.min(Math.max(Math.round(n * 2) / 2, 0), LIMITS.weeklySets);
    },
    { core: true, soon: true }
  );
}
/** A weekly set target left (data-band, on change): never a minimum above the maximum. */
export function bandChange(t: Field): void {
  const m = MK.find(x => x === t.dataset.band);
  if (!m) return;
  act(
    () => {
      const b = state.settings.bands[m];
      if (b[0] > b[1]) b.reverse();
    },
    { core: true }
  );
  rerenderKeepScroll();
}
/** A Your gym field left (data-gym, on change). */
export function gymField(t: Field): void {
  // Every Your gym field is a text input.
  if (t instanceof HTMLInputElement) gymInput(t);
}
