/* A lift's sets in Plan, opened (V, 2026-12-27): "Set Style" fills them in, a line of the plan or a week of it opens
   into its own sets, reps, weight and rest, and what is seldom changed is under "More", which names what is inside and
   says what was changed. A plan of sets all the same is the three fields it always was. Each line shows the weight it
   asks next time, read where the workout reads it (lineasks.ts). What a change does to a plan is setplan.ts's. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { act } from './act';
import { ALL_HELD, HOLD_TELLS } from './askwords';
import { curRoutineB, effTgt, findItem, maxFillSaid, rirShow } from './display';
import { effName, effShow, rirOff } from './effort';
import { leadOf, sourceOf } from './formulas';
import { LINE_OFF } from './lines';
import type { LinesNow } from './lineasks';
import { outsSaid, planSaid, setsSaid, STYLE_NAMES } from './linewords';
import {
  activeRoutine,
  deloadToday,
  EX,
  fmtWOf,
  holds,
  invalidate,
  itemName,
  liftStep,
  liftU,
  linesNow,
  loadLabel,
  maxFill,
  pushes,
  sameWeeksSaid,
  saidLoad,
  weekAsks,
  weekSaid,
  liftJump
} from './live';
import { marked } from './marks';
import type { ExerciseLike, LineAsk } from './model';
import { closeModal, confirmBox, openModal, rerenderKeepScroll } from './page';
import { onMax } from './planmax';
import { LIMITS, REST_CHOICES_S } from './records';
import { planOn, rirTgtTip, weeksOf } from './routines';
import {
  addLine,
  addWeek,
  builtByHand,
  canRemove,
  lineAt,
  moveLine,
  removeLine,
  removeWeek,
  roomForLine,
  roomForWeek,
  setWeight,
  styled,
  styleOf,
  weightOf
} from './setplan';
import type { LineAt, SetsOpen, StylePick, WeightFrom } from './setplan';
import { closeX } from './sheetsmisc';
import { state, ui } from './store';
import { say, sayWith } from './toast';
import type { Day, PlanItem, SetLine } from './types';
import { clockOf, count, numIn, PERCENT, pctOf, r1, r3, today, upFirst } from './util';
import { fieldValue } from './view';
import type { Field, Part } from './view';
import { holdLift, putPlanMax, refreshEx, syncDraftPlan, typedMax } from './worksets';
import type { Tap } from './workstate';
import { loadField } from './liftload';

/** The styles as "Set Style" lists them. */
const STYLES: Readonly<Record<StylePick, string>> = {
  same: 'Straight Sets',
  heavy: STYLE_NAMES.heavy,
  pyramid: STYLE_NAMES.pyramid,
  '531': STYLE_NAMES['531'],
  custom: 'Custom'
};
/** Those of a lift held for time: the others fill in reps. */
const HELD_STYLES: readonly StylePick[] = ['same', 'custom'];
/** The percent a line starts at where nothing says one: 5 or so easy sets of most reps. */
const FIRST_PC = 0.75;
/** What a percent filled in is rounded to. */
const PC_STEP = 0.05;
/** What stands for a weight there is none of yet. */
const NO_LOAD = '–';
const FIRST_NOTE = 'Weights show after your first workout.';

const num = (v: string | undefined): number => +(v ?? NaN);
/** A share as a percent, as its field and its line show it. */
const pcOf = (share: number): string => String(r1(share * PERCENT));

/** "Next Time": what the next workout asks, a lighter week's own weights in one; with today's done, that is a later day's. */
export const nextTime = (): { deload: boolean } => ({ deload: deloadToday() });

/* ---------- what is open ---------- */

const openOf = (uid: string): SetsOpen => (ui.setsOpen?.uid === uid ? ui.setsOpen : { uid });
const sameAt = (a: LineAt | undefined, b: LineAt): boolean => !!a && a.week === b.week && a.i === b.i;

/* ---------- one line in the list ---------- */

/** A planned exercise's sets, reps, effort and rest in one line, under its name; of a plan of weeks, where it stands. */
export function itemSaid(d: Day, it: PlanItem, ex: ExerciseLike): string {
  const weeks = weeksOf(it),
    now = weeks.length > 1 ? linesNow(it.exId, planOn(d, it), today(), false) : null;
  const said = planSaid(ex, it, weeks, now);
  return now ? said : `${said}, ${rirShow(ex) ? `${effTgt(it.rir)}, ` : ''}rest ${clockOf(+it.rest)}`;
}

/* ---------- drawing ---------- */

/** A row that opens: a line of sets, a week, or "More". */
const opener = (a: string, d: Record<string, string>, open: boolean, body: Part): TemplateResult =>
  html`<button type="button" data-act=${a} data-uid=${d['uid']} data-w=${d['w'] ?? nothing} data-i=${d['i'] ?? nothing} aria-expanded=${String(open)}>${body}<span class="chev" aria-hidden="true"></span></button>`;
const addButton = (a: string, uid: string, w: string | null, on: boolean, label: string): TemplateResult =>
  html`<button class="btn sm" data-act=${a} data-uid=${uid} data-w=${w ?? nothing} ?disabled=${!on}>${label}</button>`;
/** The words for a "+" after a number of reps. */
const outsNote = (weeks: readonly (readonly SetLine[])[]): Part =>
  (o => (o ? html`<p class="small muted rwn"><b>${o.reps}</b>: ${o.what}</p>` : nothing))(outsSaid(weeks));

/** A lift open in Plan, as its rows are drawn from. */
interface Shown {
  d: Day;
  it: PlanItem;
  ex: ExerciseLike;
  open: SetsOpen;
  /** The lines of each week, those of every week last, and what each asks. */
  weeks: SetLine[][];
  asks: LineAsk[][];
  now: LinesNow;
}

/** What "Automatic", and any other weight, means for a line among those of its week, in words; nothing where its percent says it. */
function weightNote({ ex, weeks, asks }: Shown, k: number, i: number): string {
  const lines = weeks[k],
    p = lines[i],
    { why, reason } = asks[k][i].sg,
    lead = leadOf(lines),
    from = sourceOf(lines, i),
    s = ex.timed ? 's' : '',
    by = `up once every set hits ${p.hi}${s || ' reps'}.`;
  const heavy = lines[lead],
    ofHeavy =
      heavy.pc != null
        ? 'your heaviest set'
        : `the ${heavy.lo}${ex.timed ? '-second' : '-rep'} ${heavy.n === 1 ? 'set' : 'sets'}`;
  if (from === 'pc') return '';
  if (p.top) return `Your heaviest. It goes ${by}${lead > 0 ? ' The sets before it build up to it.' : ''}`;
  // Lighter than its percent, for its reps: the workout's own words.
  if (why.k === 'line' && why.y.k === 'lighter' && why.y.full != null) return reason ?? '';
  if (p.off != null && from === 'off') return `Lighter than ${ofHeavy}. It goes up when that does.`;
  if (from === 'off')
    return `Building up: about ${pctOf(LINE_OFF)}% lighter for each step before ${ofHeavy}. It goes up when that does.`;
  return `Moves on its own: ${by}${lead === i || (lines.length === 1 && weeks.length === 1) ? '' : ` It never goes heavier than ${ofHeavy}.`}`;
}

/** Where a line's weight comes from, as its field offers it: a lift's only line has no other to be measured from. */
const FROM: readonly (readonly [WeightFrom, string])[] = [
  ['auto', 'Automatic'],
  ['top', 'Heaviest Set'],
  ['off', 'Lighter by %'],
  ['pc', '% of Max']
];

/** An open line's fields. `k`, the week shown, and `i`, its place among that week's lines. */
function lineBody(S: Shown, at: LineAt, k: number, i: number): TemplateResult {
  const { it, ex } = S,
    lines = S.weeks[k],
    p = lines[i],
    from = weightOf(p),
    key = at.week == null ? 'e' : String(at.week);
  const field = (k: string, label: string, v: string, o: { ph?: string; dec?: boolean } = {}): TemplateResult =>
    html`<label class="field">${label}<input type="text" inputmode=${o.dec ? 'decimal' : 'numeric'} data-ln=${k} data-uid=${it.uid} data-w=${key} data-i=${String(at.i)} .value=${fieldValue(v)} placeholder=${o.ph ?? nothing}></label>`;
  const note = weightNote(S, k, i),
    share = p.pc ?? p.off;
  const many = at.week == null ? (it.sp?.every?.length ?? 0) : (it.sp?.weeks[at.week].lines.length ?? 0);
  const go = (a: string, label: string, by: string, on: boolean): TemplateResult =>
    html`<button class="btn sm" data-act="lnMove" data-uid=${it.uid} data-w=${key} data-i=${String(at.i)} data-by=${by} aria-label=${label} ?disabled=${!on}>${a}</button>`;
  return html`<div class="rwb"><div class="grid3">${field('n', 'Sets', String(p.n))}${field('lo', ex.timed ? 'Min Seconds' : 'Rep Min', String(p.lo))}${field('hi', ex.timed ? 'Max Seconds' : 'Rep Max', String(p.hi))}
    <label class=${share == null ? 'field three' : 'field two'}>Weight<select data-lnfrom=${it.uid} data-w=${key} data-i=${String(at.i)}>${FROM.filter(
      ([k]) => k === from || k === 'auto' || (k === 'pc' ? !ex.timed : lines.length > 1)
    ).map(
      ([k, l]) => html`<option value=${k} .selected=${live(k === from)}>${l}</option>`
    )}</select></label>${share == null ? nothing : field('pc', 'Percent', pcOf(share), { dec: true })}</div>
    ${note ? html`<p class="small muted">${note}</p>` : nothing}
    <div class="grid3"><label class="field">Rest<select data-ln="rest" data-uid=${it.uid} data-w=${key} data-i=${String(at.i)}>${restChoices(p.rest ?? null, +it.rest)}</select></label>${ex.timed ? nothing : html`<label class="check-inline two"><input type="checkbox" data-lnout=${it.uid} data-w=${key} data-i=${String(at.i)} .checked=${live(!!p.out)}>All-Out Last Set</label>`}</div>
    ${p.out ? outsNote([[p]]) : nothing}
    <div class="rwx">${go('↑', 'Move these sets up', '-1', at.i > 0)}${go('↓', 'Move these sets down', '1', at.i < many - 1)}<span class="sp"></span>${canRemove(it, at) ? html`<button type="button" class="linkbtn q" data-act="lnDel" data-uid=${it.uid} data-w=${key} data-i=${String(at.i)}>Remove These Sets</button>` : nothing}</div></div>`;
}

/** A line of sets as a row: its sets and reps, where its weight comes from when that isn't Automatic, and what it asks next time. `k`, the week shown; `j`, its place among that week's lines. */
function lineRow(S: Shown, at: LineAt, k: number, j: number): TemplateResult {
  const { it, ex, open, weeks, asks } = S,
    p = weeks[k][j],
    on = sameAt(open.line, at),
    w = asks[k][j]?.sg.w;
  const why = [
    p.top ? 'Heaviest' : p.pc != null ? `${pcOf(p.pc)}%` : p.off != null ? `${pcOf(p.off)}% lighter` : '',
    at.week == null ? 'every week' : ''
  ].filter(Boolean);
  return html`<div class=${on ? 'rw open' : 'rw'}>${opener('lnOpen', { uid: it.uid, w: at.week == null ? 'e' : String(at.week), i: String(at.i) }, on, html`<span class="a">${setsSaid(ex, p)}${why.length ? html` <small>${upFirst(why.join(', '))}</small>` : nothing}</span><span class="w">${w == null ? NO_LOAD : saidLoad(ex, w, null)}</span>`)}${on ? lineBody(S, at, k, j) : nothing}</div>`;
}

/** A week as a row, and opened, its own lines. */
function weekRow(S: Shown, k: number): TemplateResult {
  const { it, ex, open, weeks, asks, now } = S,
    week = it.sp?.weeks[k],
    own = week?.lines ?? [],
    on = open.week === k;
  const loads = own.map((_, j) => asks[k][j]?.sg.w),
    off = week?.off;
  return html`<div class=${on ? 'rw rww open' : 'rw rww'}>${opener('weekOpen', { uid: it.uid, w: String(k) }, on, html`<span class="a">Week ${k + 1}${off ? html` <small>${pcOf(off)}% lighter</small>` : nothing}${k + 1 === now.week ? html` <span class="tag blue">Next</span>` : nothing}</span><span class="w sum">${on ? nothing : weekSaid(ex, own, loads)}</span>`)}${
    on
      ? html`<div class="rwb"><div class="rws">${own.map((_, i) => lineRow(S, { week: k, i }, k, i))}</div>
    <div class="grid3"><label class="field">Lighter by %<input type="text" inputmode="decimal" data-wkoff=${it.uid} data-w=${String(k)} .value=${fieldValue(off ? pcOf(off) : '')} placeholder="0"></label><p class="small muted two">The whole week.</p></div>
    <div class="tools">${addButton('lnAdd', it.uid, String(k), roomForLine(it), '+ Different Sets')}<span class="sp"></span>${weeks.length > 1 ? html`<button type="button" class="linkbtn q" data-act="wkDel" data-uid=${it.uid} data-w=${String(k)}>Remove Week</button>` : nothing}</div></div>`
      : nothing
  }</div>`;
}

/** Weeks that come out at one weight though planned at different percents, said once. */
function alikeNote({ d, it, ex, weeks, asks }: Shown): Part {
  const lead = weeks.map(leadOf);
  const t = sameWeeksSaid(
    ex,
    weeks.map((w, k) => ({ lead: w[lead[k]], off: it.sp?.weeks[k].off ?? 0, w: asks[k][lead[k]]?.sg.w ?? null })),
    liftStep(ex, planOn(d, it))
  );
  return t ? html`<p class="small muted rwn">${t}</p>` : nothing;
}

/** The rows of a plan of lines or weeks, and what can be added to them. */
function rowsPart(S: Shown): TemplateResult {
  const { it, weeks, asks, open, now } = S,
    every = it.sp?.every ?? [],
    k = Math.min(now.week, weeks.length) - 1,
    own = weeks[k].length - every.length;
  const none = !onMax(it.sp) && asks[k].every(a => a.sg.w == null),
    shut = !open.line || !lineAt(it, open.line)?.out;
  return weeks.length > 1
    ? html`<div class="rws">${weeks.map((_, w) => weekRow(S, w))}${every.map((_, i) => lineRow(S, { week: null, i }, k, own + i))}</div>
    ${alikeNote(S)}${none ? html`<p class="small muted rwn">${FIRST_NOTE}</p>` : nothing}
    <div class="tools">${addButton('wkAdd', it.uid, null, roomForWeek(it), '+ Week')}${addButton('lnAdd', it.uid, 'e', roomForLine(it), '+ Sets in Every Week')}</div>${shut ? outsNote(weeks) : nothing}`
    : html`<div class="rwh"><span>Sets</span><span>Next Time</span></div><div class="rws">${weeks[0].map((_, i) => lineRow(S, { week: 0, i }, 0, i))}</div>
    ${none ? html`<p class="small muted rwn">${FIRST_NOTE}</p>` : nothing}
    <div class="tools">${addButton('lnAdd', it.uid, '0', roomForLine(it), '+ Different Sets')}${addButton('wkAdd', it.uid, null, roomForWeek(it), '+ Week')}</div>${shut ? outsNote(weeks) : nothing}`;
}

/** The training max of a lift with a percent in its plan, and what it is. */
function maxPart(d: Day, it: PlanItem, ex: ExerciseLike, now: LinesNow): TemplateResult {
  return html`<div class="grid3 u-mt8"><label class="field">Training Max (${liftU(ex)})<input type="text" inputmode="decimal" data-pmax=${it.uid} .value=${fieldValue(now.max ? fmtWOf(ex, now.max.w) : '')}></label><p class="small muted two">${maxFillSaid(ex, planOn(d, it))}</p></div>`;
}

/** What "More" has inside, and what of it was changed from the usual, in words. */
function moreSaid(d: Day, it: PlanItem, ex: ExerciseLike): { inside: string; changed: string } {
  const max = onMax(it.sp),
    own = !max || weeksOf(it).some(w => w.some(p => p.pc == null));
  const inside = [
    own && (rirOff() ? 'reps to spare' : `target ${effName()}`),
    max && 'training max step',
    'load step',
    'hold',
    !it.sp && !ex.timed && 'all-out'
  ];
  const changed = [
    max && ex.pmaxBy != null && `training max step ${fmtWOf(ex, ex.pmaxBy)} ${liftU(ex)}`,
    ex.inc != null && `load step ${fmtWOf(ex, liftStep(ex, planOn(d, it)))} ${liftU(ex)}`,
    liftJump(ex) != null && `load jump ${liftJump(ex)}%`,
    holds(it.exId) && 'weight held',
    !it.sp && !!it.out && 'all-out last set'
  ];
  const said = (xs: (string | false)[]): string => upFirst(xs.filter(Boolean).join(', '));
  return { inside: said(inside), changed: said(changed) };
}
/** "More": the settings seldom changed. */
function morePart(d: Day, it: PlanItem, ex: ExerciseLike, on: boolean): TemplateResult {
  const { inside, changed } = moreSaid(d, it, ex),
    held = holds(it.exId),
    plain = !it.sp,
    pcOnly = onMax(it.sp) && weeksOf(it).every(w => w.every(p => p.pc != null));
  return html`<div class="rws mr"><div class=${on ? 'rw open' : 'rw'}>${opener('moreOpen', { uid: it.uid }, on, html`<span class="a">More${on ? nothing : html`<small class="in">${inside}${changed ? html`<i>${changed}</i>` : nothing}</small>`}</span>`)}${
    on
      ? html`<div class="rwb"><div class="grid2">${pcOnly ? nothing : html`<label class="field"><span class="hastip" data-tip=${rirTgtTip(rirOff())}>${rirOff() ? 'Reps to Spare' : `Target ${effName()}`}</span><input type="text" inputmode="decimal" data-it="rir" data-uid=${it.uid} .value=${fieldValue(effShow(it.rir))}></label>`}
    ${onMax(it.sp) ? html`<label class="field">Training Max Step (${liftU(ex)})<input type="text" inputmode="decimal" data-it="maxBy" data-uid=${it.uid} .value=${fieldValue(ex.pmaxBy != null ? fmtWOf(ex, ex.pmaxBy) : '')} placeholder="auto"></label>` : nothing}
    ${loadField('inc', ex, planOn(d, it))}${ex.timed || pcOnly ? nothing : loadField('jump', ex, planOn(d, it))}</div>
    <label class="check-inline"><input type="checkbox" data-holdit=${it.uid} .checked=${live(held)} ?disabled=${!pushes()}>Hold the Weight</label>${held ? html`<p class="small muted u-m0">${marked(pushes() ? HOLD_TELLS : ALL_HELD)}</p>` : nothing}
    ${plain && !ex.timed ? html`<label class="check-inline"><input type="checkbox" data-outit=${it.uid} .checked=${live(!!it.out)}>All-Out Last Set</label>${it.out ? outsNote(weeksOf(it)) : nothing}` : nothing}</div>`
      : nothing
  }</div></div>`;
}

/** A rest's choices, as clock times: the one kept among them whatever it is, and first, where some sets can keep the lift's own (`same`), that. */
function restChoices(now: number | null, same?: number): TemplateResult[] {
  const list =
    now == null || REST_CHOICES_S.includes(now) ? REST_CHOICES_S : [...REST_CHOICES_S, now].sort((a, b) => a - b);
  return [
    ...(same == null
      ? []
      : [html`<option value="" .selected=${live(now == null)}>Lift's Rest, ${clockOf(same)}</option>`]),
    ...list.map(s => html`<option value=${String(s)} .selected=${live(s === now)}>${s ? clockOf(s) : 'None'}</option>`)
  ];
}

/** A planned exercise's sets, opened: its style, its rest, its lines or weeks, and "More". */
export function setsPart(d: Day, it: PlanItem, ex: ExerciseLike): TemplateResult {
  const open = openOf(it.uid),
    { now, weeks: asks } = weekAsks(it.exId, planOn(d, it), nextTime()),
    S: Shown = { d, it, ex, open, weeks: weeksOf(it), asks, now };
  return html`<div class="grid3 hd"><div class="field two" id=${`ss-${it.uid}`}>Set Style<button type="button" class="selb" data-act="styleOpen" data-uid=${it.uid} aria-haspopup="dialog" aria-label=${`Set Style: ${STYLES[styleOf(it)]}`}>${STYLES[styleOf(it)]}<span class="chev" aria-hidden="true"></span></button></div>
    <label class="field">Rest<select data-it="rest" data-uid=${it.uid}>${restChoices(+it.rest)}</select></label></div>
    ${
      it.sp
        ? html`${onMax(it.sp) ? maxPart(d, it, ex, now) : nothing}${rowsPart(S)}`
        : html`<div class="grid3 u-mt8"><label class="field">Sets<input type="text" inputmode="numeric" data-it="sets" data-uid=${it.uid} .value=${fieldValue(String(it.sets))}></label>
    <label class="field">${ex.timed ? 'Min Seconds' : 'Rep Min'}<input type="text" inputmode="numeric" data-it="repMin" data-uid=${it.uid} .value=${fieldValue(String(it.repMin))}></label>
    <label class="field">${ex.timed ? 'Max Seconds' : 'Rep Max'}<input type="text" inputmode="numeric" data-it="repMax" data-uid=${it.uid} .value=${fieldValue(String(it.repMax))}></label></div>`
    }
    ${morePart(d, it, ex, !!open.more)}`;
}

/* ---------- "Set Style" ---------- */

/** Whether another planned exercise of the routine takes percents of a lift's max, which is then in use as it is. */
const maxInUse = (it: PlanItem): boolean =>
  [curRoutineB(), activeRoutine()].some(R =>
    R.days.some(d => d.items.some(x => x.uid !== it.uid && x.exId === it.exId && onMax(x.sp)))
  );
/** The training max a lift takes on as its plan first asks percents of one: about 90% of its best of late, else the one it had. */
const maxFor = (d: Day, it: PlanItem): number | null => {
  const now = linesNow(it.exId, planOn(d, it), today(), false).max;
  if (onMax(it.sp) || maxInUse(it)) return now?.w ?? EX(it.exId).pmax ?? null;
  return maxFill(it.exId, planOn(d, it), today())?.max ?? EX(it.exId).pmax ?? null;
};

/** What a style gives, in the lift's own weights where it has any. */
function styleSaid(d: Day, it: PlanItem, ex: ExerciseLike, k: StylePick): string {
  if (k === 'custom') return 'Your own sets, percentages, and weeks';
  const like = { ...it, sp: styled(it, k) },
    [lines] = weeksOf(like),
    { weeks } = weekAsks(it.exId, planOn(d, like), nextTime(), maxFor(d, it)),
    ws = weeks[0].map(a => a.sg.w);
  const u = ex.bw ? '' : ` ${liftU(ex)}`,
    at = (w: number | null, last: boolean): string => (w == null ? '' : `${loadLabel(ex, w)}${last ? u : ''}`),
    known = ws.every(w => w != null);
  const reps = (p: SetLine): string => setsSaid(ex, p).replace(/^\d+ × /, '');
  switch (k) {
    case 'same':
      return `${setsSaid(ex, lines[0])}${known ? ` at ${at(ws[0], true)}` : ''}`;
    case 'heavy':
      return known
        ? `${at(ws[0], true)} × ${reps(lines[0])}, then ${setsSaid(ex, lines[1])} at ${at(ws[1], true)}`
        : lines.map(p => setsSaid(ex, p)).join(', then ');
    case 'pyramid':
      return known
        ? lines.map((p, i) => `${at(ws[i], i === lines.length - 1)} × ${reps(p)}`).join(', ')
        : `${lines.map(reps).join(', ')} reps, heavier each set`;
    case '531':
      return known
        ? `Week 1: ${lines.map((p, i) => `${at(ws[i], i === lines.length - 1)} × ${p.lo}`).join(', ')} or more`
        : '3 weeks of 5, 3, and 1 reps, from a training max';
  }
}

/** "Set Style": what a lift's sets can be filled in as, each in its own weights. */
export function styleSheet(m: { uid: string }): TemplateResult | null {
  const f = findItem(m.uid),
    d = f?.r.days[f.di];
  if (!f || !d) return null;
  const { it } = f,
    ex = EX(it.exId),
    on = styleOf(it);
  const [now] = weekAsks(it.exId, planOn(d, it), nextTime()).weeks;
  const none = now.every(a => a.sg.w == null);
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Set Style</h3>${closeX()}</div>
    <p class="small muted u-m0-0-8">${itemName(it)}. Each one is filled in from your sets, and every set can be changed.${none ? ` ${FIRST_NOTE}` : ''}</p>
    <div class="ob-opts">${ORDER.filter(k => !ex.timed || k === on || HELD_STYLES.includes(k)).map(
      k =>
        html`<button class=${k === on ? 'ob-opt on' : 'ob-opt'} data-act="stylePick" data-uid=${m.uid} data-k=${k} aria-pressed=${String(k === on)}><b>${STYLES[k]}</b><span>${styleSaid(d, it, ex, k)}</span></button>`
    )}</div></div>`;
}
/** The order they are listed in: '531' reads as a number, which an object's keys put first. */
const ORDER: readonly StylePick[] = ['same', 'heavy', 'pyramid', '531', 'custom'];

/* ---------- changes ---------- */

/** A planned exercise's sets changed: the workout open follows it (worksets.ts), as it does any change of the plan. */
function changed(
  uid: string | undefined,
  f: (it: PlanItem, d: Day) => void,
  o: { undo?: boolean; soon?: boolean } = {}
): boolean {
  const at = findItem(uid),
    d = at?.r.days[at.di];
  if (!at || !d) return false;
  const { it } = at;
  return !!act(
    () => {
      const had = onMax(it.sp),
        max = maxFor(d, it);
      f(it, d);
      // A plan's first percent fills the lift's training max in; typed over freely.
      const e = state.exercises.find(x => x.id === it.exId);
      if (!had && onMax(it.sp) && !maxInUse(it) && e && max != null)
        Object.assign(e, { pmax: max, pmaxU: liftU(EX(e.id)), pmaxOn: today() });
      if (o.soon) return;
      invalidate();
      syncDraftPlan(at);
    },
    { core: true, ...o }
  );
}
/** Which line or week a button or a field is of. */
const atOf = (t: { dataset: DOMStringMap }): LineAt => ({
  week: t.dataset['w'] === 'e' ? null : num(t.dataset['w']),
  i: num(t.dataset['i'])
});

function useStyle(uid: string, k: StylePick): void {
  const it = findItem(uid)?.it;
  if (!it) return;
  changed(
    uid,
    x => {
      const sp = styled(x, k);
      if (sp) x.sp = sp;
      else delete x.sp;
    },
    { undo: true }
  );
  // A plan of the lifter's own that is one line yet opens on it.
  ui.setsOpen = { uid, ...(k === 'custom' && weeksOf(it).flat().length === 1 ? { line: { week: 0, i: 0 } } : {}) };
  rerenderKeepScroll();
  sayWith('styleSet', { lift: itemName(it), style: STYLES[k] });
}

/** The taps of a lift's sets in Plan; the page's action table takes them in. */
export const LINE_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  styleOpen(t) {
    if (findItem(t.dataset.uid)) openModal({ kind: 'setStyle', uid: t.dataset.uid ?? '' });
  },
  stylePick(t) {
    const uid = t.dataset.uid ?? '',
      it = findItem(uid)?.it,
      k = ORDER.find(x => x === t.dataset.k);
    closeModal();
    if (!it || !k || k === styleOf(it)) return;
    if (k === 'custom' || !builtByHand(it)) {
      useStyle(uid, k);
      return;
    }
    const ex = EX(it.exId),
      weeks = weeksOf(it),
      next = { ...it, sp: styled(it, k) };
    confirmBox(
      weeks.length > 1 ? `Replace your ${weeks.length} weeks?` : `Replace your ${weeks[0].length} rows?`,
      `${itemName(it)} will be ${k === '531' ? `${STYLES[k]} over ${next.sp?.weeks.length} weeks` : planSaid(ex, next, weeksOf(next), null)} instead. Your logged workouts stay.`,
      `Use ${STYLES[k]}`,
      () => useStyle(uid, k)
    );
  },
  lnOpen(t) {
    const o = openOf(t.dataset.uid ?? ''),
      at = atOf(t);
    ui.setsOpen = { ...o, line: sameAt(o.line, at) ? undefined : at };
    rerenderKeepScroll();
  },
  weekOpen(t) {
    const o = openOf(t.dataset.uid ?? ''),
      week = num(t.dataset.w);
    ui.setsOpen = { ...o, week: o.week === week ? undefined : week, line: undefined };
    rerenderKeepScroll();
  },
  moreOpen(t) {
    const o = openOf(t.dataset.uid ?? '');
    ui.setsOpen = { ...o, more: !o.more };
    rerenderKeepScroll();
  },
  lnAdd(t) {
    const uid = t.dataset.uid ?? '',
      { week } = atOf(t);
    changed(uid, it => {
      ui.setsOpen = { ...openOf(uid), line: addLine(it, week) };
    });
    rerenderKeepScroll();
  },
  lnMove(t) {
    const uid = t.dataset.uid ?? '';
    changed(uid, it => {
      const at = moveLine(it, atOf(t), t.dataset.by === '-1' ? -1 : 1);
      if (at) ui.setsOpen = { ...openOf(uid), line: at };
    });
    rerenderKeepScroll();
  },
  lnDel(t) {
    const uid = t.dataset.uid ?? '',
      p = (it => it && lineAt(it, atOf(t)))(findItem(uid)?.it);
    if (!p) return;
    changed(uid, it => removeLine(it, atOf(t)), { undo: true });
    ui.setsOpen = { ...openOf(uid), line: undefined };
    rerenderKeepScroll();
    sayWith('setsRemoved', { sets: count(p.n, 'set') });
  },
  wkAdd(t) {
    const uid = t.dataset.uid ?? '';
    changed(uid, it => {
      ui.setsOpen = { ...openOf(uid), week: addWeek(it), line: undefined };
    });
    rerenderKeepScroll();
  },
  wkDel(t) {
    const uid = t.dataset.uid ?? '',
      k = num(t.dataset.w);
    if (!changed(uid, it => removeWeek(it, k), { undo: true })) return;
    ui.setsOpen = { ...openOf(uid), week: undefined, line: undefined };
    rerenderKeepScroll();
    sayWith('weekRemoved', { week: k + 1 });
  }
};

/* ---------- fields ---------- */

const within = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);

/** A field of a line or a week typed in: whether it was one. Each number that reads is kept as it is typed. */
export function linesInput(t: Field): boolean {
  const k = t.dataset.ln;
  if (t.dataset.wkoff != null) {
    const n = numIn(t.value),
      [lo, hi] = LIMITS.lighter;
    changed(
      t.dataset.wkoff,
      it => {
        const w = it.sp?.weeks[num(t.dataset.w)];
        if (!w) return;
        if (n == null || n <= 0) delete w.off;
        else w.off = r3(within(n / PERCENT, lo, hi));
      },
      { soon: true }
    );
    return true;
  }
  if (!k) return t.dataset.pmax != null;
  const n = numIn(t.value);
  if (n == null && k !== 'rest') return true;
  changed(
    t.dataset.uid,
    it => {
      const p = lineAt(it, atOf(t));
      if (!p) return;
      if (k === 'rest') {
        if (n == null) delete p.rest;
        else p.rest = within(Math.round(n), 0, LIMITS.restS);
      } else if (n == null) return;
      else if (k === 'n') p.n = within(Math.round(n), 1, LIMITS.sets);
      else if (k === 'lo' || k === 'hi') p[k] = within(Math.round(n), 1, LIMITS.repRange);
      else if (p.pc != null) p.pc = r3(within(n / PERCENT, LIMITS.share[0], LIMITS.share[1]));
      else if (p.off != null) p.off = r3(within(n / PERCENT, LIMITS.lighter[0], LIMITS.lighter[1]));
    },
    { soon: true }
  );
  return true;
}

/** The share of the training max a line starts at: what it asks now, to the nearest 5%, so its weight stays about where it was. */
function pcNow(d: Day, it: PlanItem, at: LineAt): number {
  const { weeks } = weekAsks(it.exId, planOn(d, it), { before: today() }),
    k = at.week ?? 0,
    own = it.sp?.weeks[k].lines.length ?? 0,
    w = weeks[k][at.week == null ? own + at.i : at.i]?.sg.w,
    max = maxFor(d, it),
    pc = w != null && max ? Math.round(w / max / PC_STEP) * PC_STEP : FIRST_PC;
  return r3(pc >= LIMITS.share[0] && pc <= LIMITS.share[1] ? pc : FIRST_PC);
}

/** A field of a lift's sets left or picked: whether it was one. A minimum over the maximum moves the other, as in a plan of three fields. */
export function linesChange(t: Field): boolean {
  const ds = t.dataset;
  if (ds.ln || ds.wkoff != null) {
    let range = '';
    changed(ds.uid ?? ds.wkoff, it => {
      const p = lineAt(it, atOf(t));
      if (!p || p.lo <= p.hi) return;
      if (ds.ln === 'lo') p.hi = p.lo;
      else p.lo = p.hi;
      range = String(p.lo);
    });
    if (range) sayWith('rangeSet', { range });
  } else if (ds.lnfrom != null) {
    const from = FROM.find(([k]) => k === t.value)?.[0];
    if (from)
      changed(ds.lnfrom, (it, d) =>
        setWeight(it, atOf(t), from, from === 'pc' ? pcNow(d, it, atOf(t)) : from === 'off' ? LINE_OFF : undefined)
      );
  } else if (ds.lnout != null) {
    const on = t instanceof HTMLInputElement && t.checked;
    changed(ds.lnout, it => {
      const p = lineAt(it, atOf(t));
      if (p && on) p.out = true;
      else if (p) delete p.out;
    });
  } else if (ds.outit != null) {
    const on = t instanceof HTMLInputElement && t.checked;
    changed(ds.outit, it => {
      if (on) it.out = true;
      else delete it.out;
    });
  } else if (ds.holdit != null) {
    const it = findItem(ds.holdit)?.it;
    if (it) holdLift(it.exId, t instanceof HTMLInputElement && t.checked);
  } else if (ds.pmax != null) maxTyped(t);
  else return false;
  rerenderKeepScroll();
  return true;
}

/** "Training Max" typed in Plan: kept where it isn't the one shown. */
function maxTyped(t: Field): void {
  const f = findItem(t.dataset.pmax),
    d = f?.r.days[f.di];
  if (!f || !d) return;
  const ex = EX(f.it.exId),
    { max } = linesNow(ex.id, planOn(d, f.it), today(), false),
    typed = typedMax(ex, t.value);
  if (typed === undefined) {
    say('planMaxOver');
    return;
  }
  if (t.value.trim() === (max ? fmtWOf(ex, max.w) : '')) return;
  putPlanMax(ex.id, typed, liftU(ex));
}
/** "Training Max Step" typed: how far the lift's training max goes up after a good round, or by itself where blank. */
export function maxByTyped(exId: string, n: number | null): void {
  const e = state.exercises.find(x => x.id === exId),
    ex = EX(exId);
  if (!e) return;
  act(
    () => {
      const kg = n != null && n > 0 ? typedMax(ex, String(n)) : null;
      if (kg) e.pmaxBy = Math.min(kg, LIMITS.step);
      else delete e.pmaxBy;
      invalidate();
      refreshEx(exId);
    },
    { core: true, soon: true }
  );
}
