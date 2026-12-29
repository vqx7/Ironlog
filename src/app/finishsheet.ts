/* "Complete Workout": the workout as it will be saved, a lift to a row. Its sets done and filled in, those left in gray as
   their rows show them, and a check that logs those left. It opens where something is left to settle (toSettle,
   workfinish.ts), is drawn again as the workout changes, and saves only by its own buttons. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { DraftBlock, DraftSet } from './types';
import type { Draft, Tap } from './workstate';
import { EPS_SAME, count } from './util';
import { CARDIOL } from './library';
import { listLabel, shownEx } from './live';
import { state } from './store';
import { cardOf, cardsOf, draftCardio, sessProgress } from './session';
import { setShort } from './display';
import { missedTag } from './format';
import { closeX } from './sheetsmisc';
import { closeModal, rerenderKeepScroll } from './page';
import { sayWith } from './toast';
import { blockProgress, rowPR, shownAs } from './worksets';
import { finishName, markAll, saveAfterRamps, typedNotDone } from './workfinish';
import { leftIn, logRows, sameAsLast, toField, unfit } from './worktaps';

/** A set of a lift as the sheet lists it. */
interface Row {
  b: DraftBlock;
  si: number;
  s: DraftSet;
  as: ReturnType<typeof shownAs>;
  /** Saved as it stands: done, or filled in and not marked. */
  kept: boolean;
  typed: boolean;
}
const rowsOf = (d: Draft, card: readonly DraftBlock[]): Row[] =>
  card.flatMap(b =>
    b.sets.flatMap((s, si) => {
      const typed = typedNotDone(s);
      return s.warm && !typed ? [] : [{ b, si, s, as: shownAs(d, b, si), kept: !!s.done || typed, typed }];
    })
  );

/** A set in words: "205×6", "10 reps" with no weight on it, "missed" at 0. */
function said({ b, s, as }: Row): string {
  const ex = shownEx(b);
  if (as.r == null) return 'no reps yet';
  if (!as.r && !s.pt) return missedTag({ r: as.r }).trim();
  if (!ex.bw && !(Number(as.w) > 0)) return ex.timed ? `${as.r}s` : count(as.r, 'rep');
  return setShort(ex, { ...s, ...as });
}
/** Whether a set lacks what makes it count in full: its weight, or on an assisted lift the help. */
const bare = ({ b, s, as }: Row): boolean => {
  const ex = shownEx(b);
  return !s.warm && (ex.assist ? as.w == null : !ex.bw && Number(as.r) > 0 && !(Number(as.w) > 0));
};

/** The load of a lift not begun, where the app asks more than it was last done at: that last load in words; else null. */
function upFrom(card: readonly DraftBlock[], rows: readonly Row[]): string | null {
  for (const b of card) {
    const last = b.same ? null : b.prevL?.reduce((a, x) => (x[0] > a[0] ? x : a));
    const asked = Math.max(...rows.filter(x => x.b === b).map(x => x.as.w ?? -Infinity));
    if (last && asked > last[0] + EPS_SAME) return listLabel(shownEx(b), last[0], last[1], true);
  }
  return null;
}
/** What leaving the sets left out leaves: the sets done, which are saved, and the target, which waits where the sets done each reached it (blockProgress). */
function leftOut(card: readonly DraftBlock[]): string {
  const cut = card.filter(b => b.sets.some(s => !s.done && !s.warm));
  const stays = cut.every(b => blockProgress({ ...b, sets: b.sets.filter(s => s.done) })?.stays);
  const work = card.flatMap(b => b.sets.filter(s => !s.warm));
  return `${work.filter(s => s.done).length} of ${count(work.length, 'set')} done.${stays ? ' Same target next time.' : ''}`;
}

/** A lift's row. */
function liftRow(d: Draft, card: readonly DraftBlock[]): TemplateResult {
  const rows = rowsOf(d, card),
    left = rows.filter(x => !x.kept),
    typed = rows.filter(x => x.typed),
    begun = rows.some(x => x.kept),
    noLoad = rows.filter(x => bare(x) && x.kept === begun),
    ex = shownEx(card[0]),
    b = String(d.ex.indexOf(card[0]));
  const up = begun ? null : upFrom(card, rows);
  const line = (x: string): TemplateResult => html`<span class="m">${x}</span>`,
    link = (act: string, name: string): TemplateResult =>
      html`<button type="button" class="linkbtn lk" data-act=${act} data-b=${b}>${name}</button>`;
  const n = noLoad.length,
    lack = ex.assist
      ? `No help typed on ${count(n, 'set')}, so ${n === 1 ? 'it counts' : 'they count'} as your full bodyweight`
      : begun
        ? `No weight on ${count(n, 'set')}, so ${n === 1 ? "it can't be a PR" : "they can't be PRs"}`
        : 'No weight yet';
  return html`<li><div class="t"><b>${ex.name}${rows.some(x => x.s.done && rowPR(x.b, x.si, d)) ? html`<span class="bf-pr">PR</span>` : nothing}</b><span class="s">${rows.map(
    (x, i) => {
      const t = `${said(x)}${i < rows.length - 1 ? ', ' : ''}`;
      return x.kept ? t : html`<span class="g">${t}</span>`;
    }
  )}${up ? html` <span class="up">up from ${up}</span>` : nothing}</span>${
    typed.length ? line(`${count(typed.length, 'set')} filled in but not marked done`) : nothing
  }${noLoad.length ? html`${line(lack)}${link('finWeight', ex.assist ? 'Add the Help' : 'Add Weight')}` : nothing}${
    begun && left.length && !d.past && !d.editingId ? line(leftOut(card)) : nothing
  }${up ? link('finSame', 'Same as Last Time') : nothing}</div>${
    left.length || typed.length
      ? html`<button type="button" class="cbtn" data-act="finAll" data-b=${b} aria-label=${`Mark ${ex.name} done`}>✓</button>`
      : html`<span class="cbtn on" role="img" aria-label=${`${ex.name}: done`}>✓</span>`
  }</li>`;
}

/** The sheet (above). */
export function finishSheet(): TemplateResult | null {
  const d = state.draft;
  if (!d) return null;
  const cards = cardsOf(d.ex),
    rows = cards.flatMap(c => rowsOf(d, c)).filter(x => !x.s.warm),
    n = rows.filter(x => x.kept).length,
    typed = rows.some(x => x.typed),
    done = rows.some(x => x.s.done),
    sp = sessProgress(d),
    cardio = draftCardio(d);
  const some = n > 0 || cardio.length > 0 || d.ex.some(b => b.sets.some(s => s.done));
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="finH"><div class="sheet-h"><h3 id="finH">${finishName(d)}</h3>${closeX()}</div>
    <div class="rv-top"><p id="finN">${sp.k} of ${sp.n} sets done</p>${sp.k < sp.n ? html`<button type="button" class=${some ? 'btn sm' : 'btn sm primary'} data-act="finAll">Mark All Done</button>` : nothing}</div>
    <ul class="rv">${cards.map(c => liftRow(d, c))}${cardio.map(c => html`<li><div class="t"><b>${CARDIOL[c.kind || ''] || 'Cardio'}</b><span class="s">${c.min} min</span></div><span class="cbtn on" role="img" aria-label="Done">✓</span></li>`)}</ul>
    <button type="button" class="btn primary fullw u-mt10" data-act="finSave" ?disabled=${!some}>${n ? `Save ${count(n, 'Set')}` : 'Save'}</button>
    ${typed && done ? html`<button type="button" class="btn fullw u-mt8" data-act="finDone">Save Only What's Done</button>` : nothing}</div>`;
}

/** The blocks a tap is for: its lift's, or with none named the whole workout's. */
const tapped = (d: Draft, t: Tap): DraftBlock[] => {
  const b = t.dataset.b == null ? null : d.ex[Number(t.dataset.b)];
  return b ? cardOf(d.ex, b) : d.ex;
};
/** Leaves the sheet for the first set of a lift with no weight, or no reps, to take, or a number far off. */
function toBare(d: Draft, blocks: readonly DraftBlock[]): void {
  const bad = rowsOf(d, blocks).find(x => bare(x) || (!x.s.done && unfit(d, x.b, x.si)));
  if (!bad) return;
  closeModal();
  toField(d, bad.b, bad.si);
}

/** The sheet's taps. */
export const FINISH_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /* A check logs the lift's sets left as they show, and "Mark All Done" every lift's. One with no weight or reps to
     take stays as it is, its line saying so; a lift with nothing else left opens at that set. A warm-up is logged only
     with a working set left after it. */
  finAll(t) {
    const d = state.draft;
    if (!d) return;
    const blocks = tapped(d, t);
    const rows = blocks.flatMap(b => {
      const works = leftIn([b]).some(x => !b.sets[x.si].warm);
      return leftIn([b]).filter(x => (works || !b.sets[x.si].warm) && !unfit(d, b, x.si));
    });
    if (!rows.length) {
      toBare(d, blocks);
      return;
    }
    logRows(d, rows);
    rerenderKeepScroll();
    sayWith('setsLogged', { sets: count(rows.length, 'set'), at: null });
  },
  finWeight(t) {
    const d = state.draft;
    if (d) toBare(d, tapped(d, t));
  },
  finSame(t) {
    const d = state.draft;
    if (d) sameAsLast(tapped(d, t));
  },
  // What is filled in is marked done with the rest, a number far off asked about first.
  finSave() {
    closeModal();
    markAll();
  },
  finDone() {
    closeModal();
    saveAfterRamps();
  }
};
