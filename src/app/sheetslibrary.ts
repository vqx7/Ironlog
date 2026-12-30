/* The exercise library, one list wherever a lift is picked: a sheet that adds to a workout or a day of the routine or
   swaps a lift for another, and a section of Plan, whose lifts are also held and dragged into a day (plan.ts). A search, a chip for a part of the body and More Filters narrow it; with none of them
   it leads with the rest of today's plan and the lifts logged last, then the most common and all the others, and a swap
   with the closest matches. A lift's name opens the lift, "+" adds it, and adding to a day leaves the sheet open for the
   next one. Answered by actspick.ts's actions by their data-act; a search redraws the list in place, so the field keeps
   the focus and the keyboard. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { curRoutineB, findItem, libFiltered, setShort, closestTo } from './display';
import { fmtDate } from './format';
import { goalOk } from './goals';
import { COMMON_TIP, commonFirst, EQL, EQUIP, injLabel, isCommon, matchRank, ML, MUSCLES, PARTS } from './library';
import { allTimeBests, EX, exInjury, fmtWOf, IDX, liftMax, liftU, recentExIds } from './live';
import { loadWords } from './loads';
import type { PickerModal, PickerSheet } from './modals';
import type { ExerciseLike } from './model';
import { dayLabel } from './routines';
import { closeX } from './sheetsmisc';
import { howToRow } from './sheetslift';
import { renderModal, rerenderKeepScroll, staysPut } from './page';
import { state, ui } from './store';
import type { Exercise } from './types';
import { group, navRow, tap, tipButton, searchBox } from './view';
import type { Part } from './view';

/** The lifts logged last the list leads with, newest first. */
const RECENT_PICKS = 8;
/** The chip for the lifter's own exercises. */
const YOURS = 'Yours';

/** The library on Plan: it adds to the day open there, else to the last one added to, else to the first workout. */
export function planLibrary(): PickerModal {
  const days = curRoutineB().days,
    at = days.findIndex(d => d.id === ui.dayFocus),
    m = (ui.lib ??= { kind: 'picker', mode: 'library', title: 'Exercise Library' });
  if (at >= 0) m.day = at;
  else if (!days[m.day ?? -1])
    m.day = Math.max(
      0,
      days.findIndex(d => !d.rest)
    );
  return m;
}
/** The library in front of the lifter: the open sheet, or with none open the one on Plan. */
export const libraryOn = (): PickerModal | null =>
  ui.modal ? (ui.modal.kind === 'picker' ? ui.modal : null) : ui.tab === 'program' ? planLibrary() : null;
/** The library's section on Plan. */
export const LIBRARY = 'program:library';
/* The library is low on Plan, so its search showed at the foot of the screen with its list under the tab bar, or the
   keyboard. It comes up as a day opened does: as it opens, as its search is tapped, and as what it shows is chosen. */
/** Brings Plan's library to the top of the page, where its list is in view, unless it is there or past it. */
export function libraryUp(glide: boolean): void {
  const el = document.querySelector<HTMLElement>(`#view [data-sk="${LIBRARY}"]`);
  if (!el || el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).scrollMarginTop)) return;
  try {
    el.scrollIntoView({ block: 'start', behavior: glide ? 'smooth' : 'auto' });
  } catch (e) {
    // Scrolling is best effort: an old browser without the options object leaves the page where it is.
  }
}
/** The library's search on Plan taking focus: brought up at once, once the tap that gave it is over. */
export function libraryFocus(e: FocusEvent): void {
  if (e.target instanceof HTMLElement && e.target.id === 'libQ') requestAnimationFrame(() => libraryUp(false));
}
/** A change to what the library in front is narrowed to, its list drawn again from the top. */
export function narrow(f: (m: PickerModal) => void): void {
  const m = libraryOn();
  if (!m) return;
  f(m);
  if (ui.modal) renderModal();
  else staysPut('bLib', rerenderKeepScroll);
  const list = document.getElementById(ui.modal ? 'pickList' : 'bLib');
  if (list) list.scrollTop = 0;
  if (!ui.modal) libraryUp(true);
}

/** The lifts the sheet's search and filters leave: those whose name answers the search first, and the common ones first among them. */
function listed(m: PickerSheet): Exercise[] {
  const part = PARTS.find(p => p[0] === m.part)?.[1];
  return commonFirst(
    libFiltered(m.q, m.m || '', m.e || '', m.common || false).filter(
      e =>
        (!part || part.some(k => k === e.primary)) &&
        (m.part !== YOURS || !!e.custom) &&
        (m.mode !== 'goal' || goalOk(e))
    )
  ).sort((a, b) => matchRank(a.name, m.q, ML[a.primary]) - matchRank(b.name, m.q, ML[b.primary]));
}

/** The lifts already where the sheet adds to or swaps, and how the list says so. */
function usedIn(m: PickerSheet): { set: Set<string>; label: string } {
  if (m.mode === 'addBlock' || m.mode === 'swapBlock')
    return { set: new Set(state.draft ? state.draft.ex.map(b => b.exId) : []), label: 'In Workout' };
  if (m.mode === 'goal')
    return { set: new Set(state.exercises.flatMap(e => (e.goal ? [e.id] : []))), label: 'Has a Goal' };
  const f = m.mode === 'swapItem' ? findItem(m.uid) : null,
    day = f ? f.r.days[f.di] : curRoutineB().days[m.day ?? -1];
  return { set: new Set(day ? day.items.map(i => i.exId) : []), label: 'In This Day' };
}
/** An exercise's library tags: Most Common and Less Common, but not the one the list is filtered to or headed by. */
const commonTag = (e: ExerciseLike, skip?: string): Part =>
  isCommon(e) && skip !== 'common'
    ? html`<span class="tag common">Most Common</span>`
    : e.rare && skip !== 'rare'
      ? html`<span class="tag rare">Less Common</span>`
      : nothing;

/** Whether tapping a lift's row picks it, a swap or a goal: one lift is wanted, so nothing is added and none is only looked at. */
const picksWhole = (m: PickerSheet): boolean => m.mode === 'swapBlock' || m.mode === 'swapItem' || m.mode === 'goal';

/** A lift in the list: its muscle, its equipment and the best set logged, its tags, one that loads a flagged injury first, and "+" to add it; in a swap, or for a goal, the whole row picks it. */
function liftLine(
  m: PickerSheet,
  e: ExerciseLike,
  used: { set: Set<string>; label: string },
  skip?: string
): TemplateResult {
  const top = IDX().byEx[e.id] ? allTimeBests(e.id)?.top : null,
    k = exInjury(e),
    tags = html`${k ? html`<span class="tag red">Injury: ${injLabel(k)}</span>` : nothing}${used.set.has(e.id) ? html`<span class="tag blue">${used.label}</span>` : nothing}${commonTag(e, m.common || skip)}`;
  const said = html`<b>${e.name}</b><span>${ML[e.primary]} · ${EQL[e.equip] || e.equip}${e.custom ? ' · yours' : ''}${top ? ` · best ${setShort(e, top.p)}` : ''}</span><span class="tags">${tags}</span>`;
  return picksWhole(m)
    ? html`<button type="button" class="nav" data-act="pickDo" data-ex=${e.id}><span class="a">${said}</span><i class="go"></i></button>`
    : html`<div class="nav lb" data-ex=${e.id}><button type="button" class="a" data-act="libOne" data-ex=${e.id}>${said}</button><button type="button" class="ib" aria-label=${`Add ${e.name}`} data-act="pickDo" data-ex=${e.id}>+</button></div>`;
}

/** The list under the search and filters. */
function listPart(m: PickerSheet): Part {
  const used = usedIn(m),
    q = (m.q || '').trim(),
    d = state.draft;
  const row = (e: ExerciseLike): TemplateResult => liftLine(m, e, used);
  const part = (title: string, xs: readonly ExerciseLike[], skip?: string): Part =>
    xs.length ? group(skip ? xs.map(e => liftLine(m, e, used, skip)) : xs.map(row), title) : nothing;
  const sb = m.mode === 'swapBlock' && d && m.b != null ? d.ex[m.b] : undefined,
    fi = m.mode === 'swapItem' ? findItem(m.uid) : null,
    swapId = sb ? sb.exId : fi ? fi.it.exId : null;
  if (q || m.m || m.part || m.e || m.common) {
    const list = listed(m),
      // In a Limited Equipment workout, only what the gym has.
      best = !q && swapId && m.m === EX(swapId).primary ? closestTo(swapId, used.set, sb && d ? d.equip : null) : [];
    return html`${part('Closest Matches', best)}${
      list.length
        ? group(list.map(row), best.length && m.m ? `All ${ML[m.m]}` : undefined)
        : html`<p class="muted">No matches.</p>`
    }${
      m.mode !== 'goal' && q && !list.some(e => e.name.trim().toLowerCase() === q.toLowerCase())
        ? group(
            navRow(`+ Create “${q}”`, 'exNewFromPicker', {
              sub:
                m.mode === 'addBlock'
                  ? 'Added to this workout'
                  : m.mode === 'addDay'
                    ? 'Added to this day'
                    : 'A new exercise'
            })
          )
        : nothing
    }`;
  }
  const fits = (e: ExerciseLike): boolean => m.mode !== 'goal' || goalOk(e),
    all = libFiltered('', '', '', false).filter(fits),
    R = m.mode === 'addBlock' && d?.dayId ? state.routines.find(r => r.id === d.routineId) : null,
    left = R?.days.find(x => x.id === d?.dayId)?.items.map(i => EX(i.exId)) ?? [];
  return html`${part(
    "From Today's Plan",
    left.filter(e => !e.archived && !used.set.has(e.id)),
    'common'
  )}${part('Recent', recentExIds(RECENT_PICKS).map(EX).filter(fits), 'common')}${part('Most Common', all.filter(isCommon), 'common')}${part(
    'All Others',
    all.filter(e => !isCommon(e))
  )}`;
}

/** What the library is narrowed by, its search field named `id`: a search, the parts of the body, the day it adds to, and More Filters. */
function finder(m: PickerSheet, id: string): TemplateResult {
  const d = state.draft,
    R = curRoutineB();
  const chip = (name: string): TemplateResult =>
    html`<button type="button" class=${m.part === name ? 'chip on' : 'chip'} data-act="libPart" data-v=${name} aria-pressed=${String(m.part === name)}>${name}</button>`;
  return html`${searchBox(html`<input type="search" placeholder=${`Search ${state.exercises.filter(e => !e.archived).length} exercises`} aria-label="Search exercises" data-mbind="q" .value=${live(m.q || '')} id=${id} enterkeyhint="search" autocomplete="off">`)}
<div class="flt" role="group" aria-label="Part of the body">${[YOURS, ...PARTS.map(p => p[0])].map(chip)}</div>
${
  m.mode === 'library'
    ? html`<label class="field across">+ Adds To<select data-mbind="day">${R.days.map((x, i) => html`<option value=${String(i)} .selected=${live(i === m.day)}>${dayLabel(R, i)}: ${x.name}</option>`)}</select></label>`
    : nothing
}
<div class="row">${m.mode === 'goal' ? nothing : html`<button type="button" class="btn sm" data-act="exNewFromPicker">+ Create Exercise</button>`}${m.mode === 'addBlock' && d && !d.editingId && !m.one ? html`<button type="button" class="btn sm" data-act="pickEx">Pick for Me</button>` : nothing}<button type="button" class="btn sm" data-act="libMore" aria-expanded=${String(!!m.more)}>${m.more ? 'Fewer Filters' : 'More Filters'}</button></div>
${
  m.more
    ? html`<div class="grid2"><select data-mbind="m" aria-label="Muscle"><option value="" .selected=${live(!m.m)}>Muscle</option>${MUSCLES.map(([k, l]) => html`<option value=${k} .selected=${live(m.m === k)}>${l}</option>`)}</select><select data-mbind="e" aria-label="Equipment"><option value="" .selected=${live(!m.e)}>Equipment</option>${EQUIP.map(([k, l]) => html`<option value=${k} .selected=${live(m.e === k)}>${l}</option>`)}</select></div>
<div class="row"><div class="chips" role="group" aria-label="How common">${(
        [
          ['common', 'Most Common'],
          ['rare', 'Less Common']
        ] as const
      ).map(
        ([k, l]) =>
          html`<button type="button" class=${m.common === k ? 'chip on' : 'chip'} data-act="libCommon" data-v=${k} aria-pressed=${String(m.common === k)}>${l}</button>`
      )}</div>${tipButton(COMMON_TIP, 'About most common and less common')}</div>`
    : nothing
}`;
}

/** The exercise library as a sheet. */
export function pickerSheet(m: PickerSheet): TemplateResult {
  const swap = m.mode === 'swapBlock' || m.mode === 'swapItem';
  return html`<div class="sheet fixed" role="dialog" aria-modal="true" aria-labelledby="pickH"><div class="sheet-h"><h3 id="pickH">${m.title}</h3>${closeX()}</div>
${finder(m, 'pickQ')}
<div class="sheet-scroll" id="pickList">${swap && !m.q ? html`<p class="small muted u-m0">Its sets and reps carry over.</p>` : nothing}${listPart(m)}</div></div>`;
}

/** The exercise library on Plan, its list in a panel of its own so the days stay near. */
export function libraryPart(): TemplateResult {
  const m = planLibrary();
  return html`${finder(m, 'libQ')}<p class="small muted u-m8-0-0">Hold an exercise to drag it into a day, or tap +.</p><div class="libp" id="bLib">${listPart(m)}</div>`;
}

/* ---------- one exercise ---------- */

/** Where the sheet a lift was opened from puts it: a day by its name, or the workout; '' where it only looks. */
function addsTo(m: PickerSheet | null): string {
  if (!m) return '';
  if (m.mode === 'addBlock') return 'This Workout';
  return curRoutineB().days[m.day ?? -1]?.name ?? '';
}
/** A lift of the library: what it works and is done on, the way to add it, and all that can be read, changed or hidden of it. */
export function libOneSheet(m: { exId: string; from: PickerSheet | null }): TemplateResult | null {
  const e = state.exercises.find(x => x.id === m.exId && !x.archived);
  if (!e) return null;
  const to = addsTo(m.from),
    xs = IDX().byEx[e.id],
    data = { ex: e.id };
  const facts = [
    EQL[e.equip] || e.equip,
    loadWords(e),
    e.bw ? 'counts bodyweight' : '',
    e.perSide ? 'reps per side' : '',
    e.timed ? 'timed' : '',
    e.maxLoad != null ? `heaviest ${fmtWOf(e, liftMax(e) ?? 0)} ${liftU(e)}` : ''
  ].filter(Boolean);
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="loH"><div class="sheet-h"><h3 id="loH">${e.name}</h3>${closeX()}</div>
<p class="small muted u-m0-0-8">${[ML[e.primary], ...e.secondary.map(k => ML[k])].join(', ')}<br>${facts.join(' · ')}${e.custom ? ' · yours' : ''}</p>${e.note ? html`<p class="small">${e.note}</p>` : nothing}
${to ? html`<button type="button" class="btn primary fullw" ${tap('pickDo', data)}>Add to ${to}</button>` : nothing}
<div class="u-mt12">${group([
    xs
      ? navRow('Chart, Bests, and History', 'liftOpen', {
          sub: `Last done ${fmtDate(xs[xs.length - 1]?.date ?? '')}`,
          data
        })
      : nothing,
    navRow('Muscles Worked', 'bMus', { data }),
    howToRow(e),
    navRow('Edit Exercise', 'exEdit', { sub: 'Name, muscles, equipment, load step', data })
  ])}</div><button type="button" class="btn danger fullw u-mt8" ${tap('exDel', data)}>${e.custom ? 'Delete' : 'Hide from Library'}</button>${e.custom ? html`<button type="button" class="linkbtn u-minh44" ${tap('exSuggest', data)} data-tip="Only you can see your exercises. This sends it to the app's owner, who can add it to the library for everyone.">Suggest for the Library</button>` : nothing}</div>`;
}
