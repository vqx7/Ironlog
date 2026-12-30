/* The strip over a lift's sets in a workout: what today asks, last time and the heaviest set there is, side by side, and
   under them, only where there is something the lifter wouldn't expect, a line why. A lift of several kinds of sets has
   one strip, about the sets it is on now, and says which. The target's words are the engine's own (askwords.ts); what
   the sets done come to is the judge's (blockProgress). */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { ExerciseLike } from './model';
import type { DraftBlock, Need } from './types';
import { cardMax, fmtWOf, IDX, liftU, prNear, shownEx } from './live';
import { heaviestSet, setShort } from './display';
import { totalOf } from './askwords';
import { fmtDayBrief } from './format';
import { leadOf } from './formulas';
import { lineOfBlock } from './lineasks';
import { allOutWords } from './linewords';
import { effTarget, hintBare, hintOnce, lastDup, lineNow, notWarm, setsAbove, whyTarget } from './session';
import { isMain } from './setkinds';
import { trendSaid } from './trend';
import { today } from './util';
import { dirMark, tipButton } from './view';
import type { Part } from './view';
import type { Draft } from './workstate';
import {
  backOffAsk,
  backOffLine,
  blockProgress,
  loadAhead,
  loweredTo,
  maxOffer,
  onPlanMax,
  raisedByApp,
  rowLoadBare,
  rowPR
} from './worksets';

/** One of the strip's three: a label, a number and what it is of. */
interface Cell {
  l: string;
  n?: string;
  of?: string;
  /** Reached today. */
  met?: boolean;
  /** What its i says. */
  tip?: string;
}
const cellPart = (c: Cell): TemplateResult =>
  html`<div class=${c.met ? 'met' : nothing}><div class="l">${c.l}${c.tip ? tipButton(c.tip, 'Why this target') : ''}</div><div class="v">${c.n ? html`<b>${c.n}</b>` : ''}${c.of}</div></div>`;

/** What the sets of a line are to give now, its target brought down to the sets it has; the plan's own least where there is nothing to beat. */
export function needNow(b: DraftBlock, ex: ExerciseLike): Need {
  const t = effTarget(b),
    s = ex.timed ? 's' : '';
  if (t?.kind === 'reps' && !t.more && (t !== b.tgt || !b.need))
    return [`${Number(t.total) + 1}${s}+`, Number(t.n) !== 1 ? totalOf(ex) : ex.timed ? '' : 'reps'];
  return b.need ?? [`${b.plan.repMin}${s}+`, ex.timed ? 'a hold' : 'a set'];
}

/** The target: the load, or which sets, over what they are to give, then over what they have given. */
function targetCell(card: readonly DraftBlock[], b: DraftBlock, ex: ExerciseLike): Cell {
  const load = (w: number): string => rowLoadBare(b, w);
  const [n, of] = needNow(b, ex);
  if (b.inj && b.head && b.sw != null) return { l: b.head, n: load(b.sw) };
  // Nothing to beat yet: the plan's least, and, on a card of several kinds of sets, which of them it is of.
  if (b.head) {
    const at = setsAbove(card, b) + 1,
      k = b.sets.filter(isMain).length,
      many = card.length > 1;
    return {
      l: many ? `${b.head}, ${k === 1 ? `set ${at}` : `sets ${at}-${at + k - 1}`}` : b.head,
      n,
      of: ex.timed ? (many && k === 1 ? '' : of) : many && k === 1 ? 'reps' : of.includes('reps') ? of : `reps ${of}`
    };
  }
  const p = blockProgress(b),
    tip = whyTarget(b),
    first = setsAbove(card, b) + 1,
    sets = b.sets.filter(isMain).length,
    one = card.length > 1 && sets === 1,
    w = b.tgt?.w ?? b.sw;
  // Moved in the workout, by the app: the load the next set is at, and, once lighter, the plan's own least.
  const low = loweredTo(b),
    up = low == null && raisedByApp(b) ? loadAhead(b) : null,
    now = low ?? (up != null && w != null && up > w ? up : null);
  const l =
    card.length > 1
      ? `Target, ${one ? `set ${first}` : `sets ${first}-${first + sets - 1}`}`
      : now != null
        ? `Now, ${load(now)}`
        : w == null
          ? 'Target'
          : `Target, ${load(w)}`;
  const beat = p?.beat ? { l: 'Target beaten', met: true } : { l };
  // Beaten by one heavier set, its count of reps not reached: the set that did it.
  const won = p?.beat && p.by && (p.got == null || p.got < p.of) ? p.by : null;
  if (won) return { ...beat, n: setShort(ex, { w: won.w, r: won.r, u: won.u }), tip };
  if (p?.got != null) return { ...beat, n: String(p.got), of: `of ${p.of}${ex.timed ? 's' : ' reps'}`, tip };
  if (low != null) return { l, n: `${b.plan.repMin}+`, of: 'a set', tip };
  return { ...beat, n, of: one && w != null && of === 'reps' ? `at ${load(w)}` : of, tip };
}

/** Last time: its day, over its one set or all its reps; nothing before one. */
function lastTime(b: DraftBlock, ex: ExerciseLike): Cell | null {
  const reps = b.prevR ?? [];
  if (!b.last) return null;
  return {
    l: b.prevOn ? `Last, ${fmtDayBrief(b.prevOn, today())}` : 'Last',
    of: reps.length > 1 ? `${reps.reduce((t, r) => t + r, 0)}${ex.timed ? 's' : ' reps'}` : (b.prev?.[0] ?? '–')
  };
}

/** The most reps over last time's a set named in a workout is ahead by: what the target itself asks (Stats names REACH_REPS). */
const PR_REPS = 1;
/** The set that would be a PR today, by the rule Stats' Work Toward goes by (coach.ts prNearIn), at what the lift's heaviest
    sets were asked: while one of them is left, none is made yet, and the weight is still the one asked; '' for none. */
function forPR(d: Draft, card: readonly DraftBlock[], ex: ExerciseLike): string {
  const b = card[leadOf(card.map(lineOfBlock))],
    left = b.sets.some(s => isMain(s) && !s.done),
    moved = b.same || loweredTo(b) != null || raisedByApp(b);
  if (d.past || d.editingId || !left || moved || card.some(x => x.sets.some((_, si) => rowPR(x, si, d)))) return '';
  const r = prNear(
    b.exId,
    { w: b.sw ?? null, tgt: b.tgt ?? null, lastR: (b.lastR ?? []).map(Number), lastW: b.lastW },
    b.ln?.out ? Infinity : b.plan.repMax
  );
  return r && r.k <= PR_REPS ? setShort(ex, r.to) : '';
}

/** The heaviest set there is of the lift, up to the workout's day, or, on a plan of percents, the training max they are of. */
function heaviest(d: Draft, card: readonly DraftBlock[], ex: ExerciseLike): Cell | null {
  if (onPlanMax(card)) {
    const w = cardMax(card, d.date)?.max?.w;
    return w == null ? null : { l: 'Training Max', of: `${fmtWOf(ex, w)} ${liftU(ex)}` };
  }
  const h = heaviestSet(card[0].exId, d.past ? d.date : '');
  return h && { l: `Heaviest, ${fmtDayBrief(h.date, today())}`, of: setShort(ex, h.set) };
}

/** The lines the strip says under its numbers: why a target isn't what the workouts before would lead to, what a day with nothing to beat is, how an all-out set is done as it comes up, and one tap to go lighter on a lift going nowhere. */
function underPart(
  d: Draft,
  card: readonly DraftBlock[],
  b: DraftBlock,
  bi: number,
  seen: Set<string>
): TemplateResult[] {
  const ex = shownEx(b),
    p = blockProgress(b),
    kind = ex.assist ? 'assisted' : ex.bw ? 'bodyweight' : 'loaded';
  // Once a set moved the ones after it, the line under them says why; the reason for the load it left is gone.
  const why = !b.target ? hintOnce(hintBare(b), b.hintAgain, kind, seen) : b.adj ? '' : b.reason;
  // Said where the all-out set is the one to do, not three sets before it.
  const how =
    b.ln?.out && b.sets.filter(s => isMain(s) && !s.done).length === 1
      ? allOutWords(ex, { ...b.plan, out: true, sets: 1 })
      : [];
  const off = card.length > 1 ? null : backOffAsk(d, b),
    way = off ? IDX().exStats[b.exId]?.trend : null;
  const said: (Part | undefined)[] = [
    // The sets its Last column can't show, beside the ones it can.
    b.last && (b.prevOff || lastDup(d, bi)) ? b.last : '',
    why,
    ...how,
    p?.stays ? 'Fewer sets than usual, so this target carries over to next time.' : '',
    b.easier ? html`<span class="ez">${b.easier}</span>` : ''
  ];
  // The set that would be a PR ends the first line, or is the one line where there is none.
  const near = forPR(d, card, ex),
    pr = near ? html` <b class="forpr">${near} is a PR</b>` : '',
    say = said.filter(x => x != null && x !== '');
  if (!say.length && near) say.push('');
  const lines = say.map((x, i) => html`<p class="x">${x}${i ? '' : pr}</p>`);
  // The offer's line keeps its place, blank, once the offer is gone (worksets.ts backOffLine).
  if (card.length > 1 || !backOffLine(d, b)) return lines;
  const offer =
    off?.w == null
      ? '\u00a0'
      : html`${way?.word === 'down' || way?.word === 'flat' ? html`${dirMark(way.word, { said: true })} <span class="wd">${trendSaid(way)}. </span>` : ''}<button type="button" class="linkbtn" data-act="bBackOff" data-b=${bi}>Back Off to ${rowLoadBare(b, off.w)}</button> ${tipButton('As a rule of thumb, drop about 10%, then work back up.', 'Why back off')}`;
  return [...lines, html`<p class="x off" aria-hidden=${off?.w == null ? 'true' : nothing}>${offer}</p>`];
}

/** The strip of a lift's card, about the line of sets it is on. */
export function stripPart(d: Draft, card: readonly DraftBlock[], seen: Set<string>): TemplateResult {
  const b = lineNow(card) ?? card[card.length - 1],
    bi = d.ex.indexOf(b),
    ex = shownEx(b);
  const first = targetCell(card, b, ex),
    rest = [lastTime(b, ex), heaviest(d, card, ex)].filter(c => c !== null);
  const offer = card.some(x => x.sets.some(s => s.done && notWarm(s))) ? null : maxOffer(d, b);
  return html`<div class="strip" id=${`strip-${d.ex.indexOf(card[0])}`}>${cellPart(first)}${rest.length ? html`<div class="sp2">${rest.map(cellPart)}</div>` : ''}${underPart(d, card, b, bi, seen)}</div>${offer != null ? html`<div class="row u-mt8"><button type="button" class="btn sm" data-act="maxUse" data-b=${bi}>Use ${rowLoadBare(b, offer)}</button></div>` : ''}`;
}
