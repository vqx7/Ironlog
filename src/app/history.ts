/* History: every workout and every cardio entry, newest first under its month, as cards (V's yes to the drawing,
   2026-12-27). A search finds a lift, a workout or a kind of cardio, and the chips leave the workouts with a PR, those of
   one day of the plan, or cardio. A card opened has each lift's sets, and Do Again, Edit and Delete. Recently Deleted and
   Import Workouts stand under the list. Starting a workout from a card (Edit, Do Again) and the sheets opened from here
   (the calendar, a past workout, an import) are the workout's and the sheets' own actions (actsstart.ts, the sheets*.ts
   modules), reached by the button's data-act through events.ts's table. */

import { picStripSaved } from './notepics';
import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { repeat } from 'lit-html/directives/repeat.js';
import { act, toTrash, trashShown } from './act';
import { CARDIOL, CWHENL, ML, nameMatch } from './library';
import { MONTHS, WEEKDAYS, fmtDate, sessTm, workoutName } from './format';
import { TRASH_DAYS, TRASH_MAX, sessCmp } from './records';
import { CHK_Q, chkWord } from './coach';
import { count, dayOfMonth, dayOfWeek, monthOf, today, yearOf } from './util';
import { cardsOf, joined } from './session';
import { appU, EX, IDX, listLabel, sessionWords, shownEx, toDApp } from './live';
import { sessionTag } from './logindex';
import { loadNote } from './loads';
import { normalize } from './normalize';
import { HIST_PAGE, setState, state, ui } from './store';
import { distShow, distU, itemOfSet, setShort, setStr } from './display';
import { group, markup, navRow, pageTitle, searchBox, tabFoot } from './view';
import { PR_ICON } from './icons';
import type { Part } from './view';
import type { CardioEntry, LoggedSet, Session, SessionEx } from './types';
import type { ExerciseLike, Pr } from './model';
import { UNDO_DAYS } from './storage';
import { pageTo } from './frame';
import { confirmBox, openModal, render, rerenderKeepScroll } from './page';
import { say, sayWith } from './toast';
import { closeX } from './sheetsmisc';
import { unitOnGrid } from './units';
import { isDone } from './setkinds';

/* ---------- what the list holds ---------- */

/** One card of the list: a workout, or a cardio entry. */
type Entry =
  | { id: string; date: string; s: Session; c?: undefined }
  | { id: string; date: string; c: CardioEntry; s?: undefined };

/** The chips kept to the days of the plan done last; a workout of any other is found by its name in the search. */
const DAY_CHIPS = 12;
/** What stands before a day's name in the chip that is on (ui.histChip), so a day named "prs" is a day. */
const DAY = 'day:';

/** Whether a section of History is hidden (Edit Sections). */
const hid = (k: string): boolean => state.settings.hidden.includes(`history:${k}`);
/** What a workout is called: a lighter week's name without its ending, which its tag says. */
const nameOf = (s: Session): string => workoutName(s);

/** Every card, newest first: the workouts, and cardio after the workouts of its day. */
function entries(): Entry[] {
  const all: Entry[] = [
    ...[...state.sessions].sort((a, b) => sessCmp(b, a)).map(s => ({ id: s.id, date: s.date, s })),
    ...(hid('cardio') ? [] : state.cardio.map(c => ({ id: c.id, date: c.date, c })))
  ];
  return all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : Number(!!a.c) - Number(!!b.c)));
}

/** Which lifts a search finds, each looked up once. */
function liftFinder(q: string): (b: SessionEx) => boolean {
  const seen = new Map<string, boolean>();
  return b => {
    const ex = shownEx(b),
      k = `${b.exId} ${ex.name}`,
      was = seen.get(k);
    if (was != null) return was;
    const hit = nameMatch(ex.name, q, ML[EX(b.exId).primary]);
    seen.set(k, hit);
    return hit;
  };
}
const cardioName = (c: CardioEntry): string => CARDIOL[c.kind] || 'Cardio';
/** The PRs counted (as Today and Stats count them), by workout. */
function prsBy(): Map<string, Pr[]> {
  const by = new Map<string, Pr[]>();
  for (const p of IDX().prs) if (p.big) by.set(p.sid, [...(by.get(p.sid) || []), p]);
  return by;
}

/* ---------- a card ---------- */

/** The letters of a weekday's name a card shows over the date. */
const DAY_LETTERS = 3;
const dayName3 = (d: string): string => (WEEKDAYS[dayOfWeek(d)] ?? '').slice(0, DAY_LETTERS);

/** After a list of sets: what the load and reps mean, when not a plain total. */
function histUnits(ex: ExerciseLike): Part {
  const bits: string[] = [];
  const n = loadNote(ex).trim();
  if (n) bits.push(n);
  if (ex.perSide) bits.push(ex.timed ? 'seconds per side' : 'reps per side');
  return bits.length ? ` · ${bits.join(', ')}` : nothing;
}

/* What the app asked of each set as it was ticked (391), listed under what was done when Settings asks for it (off
   by default, V 2026-11-12: kept, not in the way): a load and reps as a set reads, or the one of them asked. */
/** The asked line of an exercise in History, or nothing: the setting off, or no set kept what was asked. */
function askedLine(ex: ExerciseLike, sets: readonly LoggedSet[]): Part {
  if (!state.settings.askedShow) return nothing;
  const said = sets.flatMap(x =>
    !x.sg
      ? []
      : [
          x.sg[0] != null && x.sg[1] != null
            ? // The load the app asked, made on its equipment's steps in that equipment's unit (unitOnGrid).
              setShort(ex, { w: x.sg[0], r: x.sg[1], u: unitOnGrid(x.sg[0]) })
            : x.sg[1] != null
              ? `${x.sg[1]} ${ex.timed ? 's' : 'reps'}`
              : listLabel(ex, x.sg[0] ?? 0, unitOnGrid(x.sg[0] ?? 0))
        ]
  );
  return said.length ? html`<span class="s">Asked: ${said.join(', ')}</span>` : nothing;
}

/** The gold cup beside a workout or a lift with `n` counted PRs. */
function prBadge(n: number): TemplateResult {
  const said = `${count(n, 'PR')} smashed`;
  return html`<span class="prb" role="img" aria-label=${said} data-tip=${said}>${markup(PR_ICON)}</span>`;
}

/** A lift's sets, each in full, with what its load and reps mean. */
const setsLine = (ex: ExerciseLike, sets: readonly LoggedSet[]): TemplateResult =>
  html`<span class="s">${sets.map(x => setStr(ex, x)).join(', ')}${histUnits(ex)}</span>`;

/** What a card is drawn with beside its own workout. */
interface Around {
  /** The workouts sharing its day, so each says its start time. */
  many: ReadonlySet<string>;
  prs: ReadonlyMap<string, Pr[]>;
  words: Readonly<Record<string, Record<string, string>>>;
  vol: ReadonlyMap<string, number>;
  /** Whether a search finds a lift, or null with none typed. */
  finds: ((b: SessionEx) => boolean) | null;
}

/** A card: its day and date, what it was and its size, and its body once opened. */
function card(
  e: Entry,
  name: string,
  tags: Part,
  meta: string,
  badge: Part,
  under: Part,
  body: () => Part
): TemplateResult {
  const open = ui.histOpen === e.id;
  return html`<section class="hc" id=${`h-${e.id}`}><button type="button" class="hch" data-act="histToggle" data-id=${e.id} aria-expanded=${String(open)}><span class="d"><i>${dayName3(e.date)}</i><b>${dayOfMonth(e.date)}</b></span><span class="a"><b>${name}${tags}</b><span>${meta}</span></span>${badge}<span class="chev" aria-hidden="true"></span></button>${open ? html`<div class="hcb">${body()}</div>` : under}</section>`;
}
const tag = (t: string): TemplateResult => html` <span class="tag">${t}</span>`;

function workoutCard(e: Entry & { s: Session }, x: Around): TemplateResult {
  const { s } = e,
    prs = x.prs.get(s.id) ?? [],
    words = x.words[s.id] ?? {},
    sets = s.ex.reduce((a, b) => a + b.sets.filter(isDone).length, 0);
  const tags = html`${s.deload ? html` <span class="tag blue">Deload</span>` : s.light ? tag('Lighter') : nothing}${s.free && !/freestyle/i.test(s.dayName || '') ? tag('Freestyle') : nothing}${Object.values(words).includes('fewer sets') ? tag('Fewer Sets') : nothing}${s.demo ? tag('Demo') : nothing}`;
  const meta = [x.many.has(s.date) ? sessTm(s) : '', count(sets, 'set'), s.durMin ? `${s.durMin} min` : ''];
  // The lifts a search found, each with its sets, so what was done is read without opening the card.
  const found = x.finds ? cardsOf(s.ex).filter(c => x.finds?.(c[0])) : [];
  const under = found.length
    ? html`<div class="hcb">${found.map(c => {
        const b = joined(c);
        return html`<div class="hl"><b class="n">${shownEx(b).name}</b>${setsLine(shownEx(b), b.sets)}</div>`;
      })}</div>`
    : nothing;
  return card(
    e,
    nameOf(s),
    tags,
    meta.filter(Boolean).join(' · '),
    prs.length ? prBadge(prs.length) : nothing,
    under,
    () => workoutBody(s, words, prs, x.vol.get(s.id) ?? 0)
  );
}

/** A workout opened: how it felt, each lift with its sets, the weight lifted, its notes, and what can be done with it. */
function workoutBody(
  s: Session,
  words: Readonly<Record<string, string>>,
  prs: readonly Pr[],
  vol: number
): TemplateResult {
  const chk = s.chk,
    felt = chk
      ? CHK_Q.filter(([k]) => chk[k])
          .map(([k, l, n]) => `${l.toLowerCase()} ${chkWord(n[(chk[k] || 1) - 1] || '')}`)
          .join(', ')
      : '';
  return html`${felt ? html`<div class="hl"><span class="s">Felt: ${felt}</span></div>` : nothing}${cardsOf(s.ex).map(
    c => {
      // A lift is one entry, whatever its plan's lines of sets.
      const b = joined(c),
        ex = shownEx(b),
        n = prs.filter(p => p.exId === b.exId && c.some(x => itemOfSet(s.ex, p.exId, p) === x)).length,
        w = words[b.exId];
      return html`<div class=${n ? 'hl hpr' : 'hl'}><button type="button" class="linkbtn n" data-act="liftOpen" data-ex=${b.exId}>${ex.name}</button>${n ? prBadge(n) : nothing}${w && !(w === 'deload' && s.deload) && !(w === 'lighter' && s.light) ? tag(sessionTag(w)) : nothing}${setsLine(ex, b.sets)}${askedLine(ex, b.sets)}${b.note ? html`<span class="s">${b.note}</span>` : nothing}${picStripSaved(b.pics)}</div>`;
    }
  )}<div class="hl"><span class="s">${Math.round(toDApp(vol) ?? 0).toLocaleString()} ${appU()} lifted</span>${s.notes ? html`<span class="s">${s.notes}</span>` : nothing}${picStripSaved(s.pics)}</div>
<div class="row u-mt10"><button type="button" class="btn sm" data-act="histRepeat" data-id=${s.id} data-tip="Starts today's workout with these exercises">Do Again</button><button type="button" class="btn sm" data-act="histEdit" data-id=${s.id}>Edit</button><button type="button" class="btn sm danger hdel" data-act="histDel" data-id=${s.id}>Delete</button></div>`;
}

function cardioCard(e: Entry & { c: CardioEntry }): TemplateResult {
  const { c } = e;
  return card(
    e,
    cardioName(c),
    c.demo ? tag('Demo') : nothing,
    [`${c.min} min`, c.dist ? `${distShow(c.dist)} ${distU()}` : '', c.hr ? `${c.hr} bpm` : '']
      .filter(Boolean)
      .join(' · '),
    nothing,
    nothing,
    () =>
      html`<div class="hl"><span class="s">${c.when !== 'solo' ? CWHENL[c.when] || '' : 'On its own'}</span>${c.note ? html`<span class="s">${c.note}</span>` : nothing}</div><div class="row u-mt10"><button type="button" class="btn sm danger hdel" data-act="cardioDel" data-id=${c.id}>Delete</button></div>`
  );
}

/* ---------- the page ---------- */

/** The chips: all of it, the workouts with a PR, each day of the plan done, the latest first, and cardio. */
function chips(all: readonly Entry[]): [string, string][] {
  const days = [...new Set(all.flatMap(e => (e.s && !e.s.free ? [nameOf(e.s)] : [])))],
    cardio: [string, string][] = all.some(e => e.c) ? [['cardio', 'Cardio']] : [];
  return [
    ['', 'All'],
    ['prs', 'PRs Only'],
    ...days.slice(0, DAY_CHIPS).map((n): [string, string] => [DAY + n, n]),
    ...cardio
  ];
}

/** The months of the list as drawn, each with what the whole of it holds: its workouts, their PRs and its cardio. */
function monthHead(ym: string, es: readonly Entry[], prs: ReadonlyMap<string, Pr[]>): TemplateResult {
  const ws = es.filter(e => e.s),
    n = ws.reduce((a, e) => a + (prs.get(e.id)?.length ?? 0), 0),
    c = es.length - ws.length;
  const y = yearOf(ym);
  return html`<div class="mh"><h3>${MONTHS[Number(ym.slice(-2)) - 1]}${y === yearOf(today()) ? '' : ` ${y}`}</h3><span>${[ws.length || !c ? count(ws.length, 'workout') : '', n ? count(n, 'PR') : '', c ? `${c} cardio` : ''].filter(Boolean).join(' · ')}</span></div>`;
}

/** History, as a template of the log and `ui`. */
export function viewHistory(): TemplateResult {
  const all = entries(),
    ss = state.sessions,
    first = ss.reduce((a, x) => (!a || x.date < a ? x.date : a), ''),
    demo = ss.filter(x => x.demo).length;
  const head = pageTitle(
    '',
    'History',
    ss.length
      ? `${count(ss.length, 'workout')} since ${fmtDate(first)}${demo ? ` (${demo === ss.length ? 'demo' : `${demo} demo`})` : ''}`
      : 'No workouts yet',
    html`<button type="button" class="btn sm" data-act="pastOpen">+ Past Workout</button>`
  );
  const gone = trashShown().length;
  const foot = html`<div class="u-mt14">${group(
    html`${gone && !hid('trash') ? navRow('Recently Deleted', 'trashOpen', { value: String(gone) }) : nothing}${navRow(
      'Import Workouts',
      'impOpen',
      { sub: 'From notes, a spreadsheet, or another app' }
    )}`
  )}</div>${tabFoot('history')}`;
  const cal = html`<button type="button" class="btn sm" data-act="calOpen">Calendar</button>`;
  if (!all.length)
    return html`${head}<div class="card"><p class="u-m0">Each workout you save shows here, with every set.</p><div class="row u-mt10">${cal}</div></div>${foot}`;
  const opts = chips(all);
  if (!opts.some(([k]) => k === ui.histChip)) ui.histChip = '';
  const on = ui.histChip,
    q = ui.histQ.trim(),
    finds = q ? liftFinder(q) : null,
    prs = prsBy();
  const shown = all.filter(e => {
    if (on === 'cardio' && !e.c) return false;
    if (on.startsWith(DAY) && !(e.s && !e.s.free && DAY + nameOf(e.s) === on)) return false;
    if (finds && e.c && !nameMatch(cardioName(e.c), q) && !nameMatch('Cardio', q)) return false;
    if (finds && e.s) {
      const hit = e.s.ex.filter(finds).map(b => b.exId);
      if (!hit.length && !nameMatch(nameOf(e.s), q)) return false;
      // Found by its lifts, a workout's PRs are theirs.
      const won = (prs.get(e.id) ?? []).filter(p => !hit.length || hit.includes(p.exId));
      if (won.length) prs.set(e.id, won);
      else prs.delete(e.id);
    }
    return on !== 'prs' || prs.has(e.id);
  });
  // Only the cards on the page are drawn: past a few hundred workouts, drawing every one stalls a phone.
  const page = shown.slice(0, ui.histLimit),
    byDay = new Map<string, number>();
  for (const s of ss) byDay.set(s.date, (byDay.get(s.date) ?? 0) + 1);
  const x: Around = {
    many: new Set([...byDay].filter(([, n]) => n > 1).map(([d]) => d)),
    prs,
    words: sessionWords(page.flatMap(e => (e.s ? [e.id] : []))),
    vol: new Map(IDX().sessVol.map(v => [v.id, v.vol])),
    finds
  };
  const months = [...new Set(page.map(e => monthOf(e.date)))];
  return html`${head}<div class="hfind">${searchBox(
    html`<input type="search" placeholder="Search a lift" aria-label="Search a lift or workout" data-hq .value=${live(ui.histQ)} enterkeyhint="search" autocomplete="off">`
  )}${cal}</div>
<div class="flt" role="group" aria-label="Show">${opts.map(([k, l]) => html`<button type="button" class=${k === on ? 'chip on' : 'chip'} aria-pressed=${String(k === on)} data-act="histChip" data-v=${k}>${l}</button>`)}</div>
${months.map(
  ym =>
    html`${monthHead(
      ym,
      shown.filter(e => monthOf(e.date) === ym),
      prs
    )}${repeat(
      page.filter(e => monthOf(e.date) === ym),
      e => e.id,
      e => (e.s ? workoutCard(e, x) : cardioCard(e))
    )}`
)}${
    shown.length
      ? nothing
      : html`<div class="card" role="status"><p class="u-m0">Nothing found.</p><div class="row u-mt10"><button type="button" class="btn sm" data-act="histClear">Show All</button></div></div>`
  }${
    shown.length > page.length
      ? html`<button type="button" class="btn fullw u-mt10" data-act="histMore">${shown.length - page.length > HIST_PAGE ? `Show ${HIST_PAGE} More of ${shown.length - page.length}` : `Show the Last ${shown.length - page.length}`}</button>`
      : nothing
  }${foot}`;
}

/** What was typed in the search, the list drawn again from its top: whether the field was it. */
export function historyInput(t: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): boolean {
  if (t.dataset.hq == null) return false;
  ui.histQ = t.value;
  ui.histLimit = HIST_PAGE;
  rerenderKeepScroll();
  return true;
}

/** Opens a workout's card in History, with enough cards drawn to reach it, and brings it up. */
export function showWorkout(id: string): void {
  ui.histChip = '';
  ui.histQ = '';
  ui.histOpen = id;
  ui.histLimit = Math.max(HIST_PAGE, entries().findIndex(e => e.id === id) + 1);
  pageTo(0);
  render();
  try {
    document.getElementById(`h-${id}`)?.scrollIntoView({ block: 'start' });
  } catch (e) {
    // Scrolling is best effort.
  }
}

/* ---------- Recently Deleted ---------- */

/** What a copy in Recently Deleted is called. */
function trashName(x: (typeof state.trash)[number]): string {
  const d = x.data;
  const date = typeof d.date === 'string' ? d.date : '';
  if (x.kind === 'session')
    return `${workoutName({ dayName: typeof d.dayName === 'string' ? d.dayName : null })}, ${fmtDate(date)}`;
  if (x.kind === 'cardio') return `${(typeof d.kind === 'string' && CARDIOL[d.kind]) || 'Cardio'}, ${fmtDate(date)}`;
  return `Routine: ${(typeof d.name === 'string' && d.name) || 'Routine'}`;
}

/** "Recently Deleted": each copy kept, to restore or to delete for good. */
export function trashSheet(): TemplateResult {
  const tr = trashShown();
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="trH"><div class="sheet-h"><h3 id="trH">Recently Deleted</h3>${closeX()}</div><p class="small muted">The last ${TRASH_MAX} things deleted, each kept ${TRASH_DAYS} days.</p>${
    tr.length
      ? html`<div class="gp">${tr.map(x => {
          const nm = trashName(x);
          return html`<div class="nav"><span class="a"><b>${nm}</b><span>${x.clash ? 'Edited on two devices' : `Deleted ${fmtDate(x.date)}`}</span></span><button type="button" class="btn sm" data-act="restore" data-id=${x.id} data-k=${x.kind}>Restore</button><button type="button" class="ib sm" data-act="trashDel" data-id=${x.id} data-k=${x.kind} aria-label=${`Delete ${nm} for good`}>✕</button></div>`;
        })}</div><button type="button" class="btn danger fullw" data-act="trashEmpty">Delete All for Good</button>`
      : html`<p>Nothing here.</p>`
  }</div>`;
}

/* ---------- what History does ---------- */

/** The element a tap came from, as the page's dispatch hands it (data-act). */
type Tap = { dataset: DOMStringMap };

/** History's actions, by the data-act their buttons carry; the page's action table takes them in. */
export const HISTORY_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  histToggle(t) {
    ui.histOpen = ui.histOpen === t.dataset.id ? null : t.dataset.id;
    rerenderKeepScroll();
  },
  histChip(t) {
    ui.histChip = t.dataset.v ?? '';
    ui.histLimit = HIST_PAGE;
    rerenderKeepScroll();
  },
  histClear() {
    ui.histChip = '';
    ui.histQ = '';
    rerenderKeepScroll();
  },
  trashOpen() {
    openModal({ kind: 'trash' });
  },
  histMore() {
    ui.histLimit += HIST_PAGE;
    rerenderKeepScroll();
  },
  cardioDel(t) {
    const c = state.cardio.find(x => x.id === t.dataset.id);
    if (!c) return;
    const id = c.id;
    confirmBox(
      'Delete This Cardio?',
      `${cardioName(c)}, ${fmtDate(c.date)}, ${c.min} min. It stays in **Recently Deleted** for ${TRASH_DAYS} days.`,
      'Delete',
      () => {
        const done = act(
          () => {
            const c2 = state.cardio.find(x => x.id === id);
            if (c2) toTrash('cardio', c2);
            state.cardio = state.cardio.filter(x => x.id !== id);
          },
          { check: () => state.cardio.some(x => x.id === id), undo: true }
        );
        if (!done) return;
        rerenderKeepScroll();
        say('cardioToDeleted');
      },
      true
    );
  },
  /* Recently deleted is already deleted, so one item goes on a tap with Undo;
     all of them ask first (V: no way to clear it). */
  trashDel(t) {
    const x = state.trash.find(y => y.id === t.dataset.id && y.kind === t.dataset.k);
    if (!x) return;
    act(
      () => {
        state.trash = state.trash.filter(y => y !== x);
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    say('deletedForGood');
  },
  trashEmpty() {
    const n = trashShown().length;
    if (!n) return;
    confirmBox(
      `Delete ${n} Item${n > 1 ? 's' : ''} for Good?`,
      `**Undo** in **Settings** can still bring ${n > 1 ? 'them' : 'it'} back for ${UNDO_DAYS} days.`,
      'Delete All',
      () => {
        act(
          () => {
            state.trash = [];
          },
          { core: true, undo: true }
        );
        rerenderKeepScroll();
        say('deletedCleared');
      },
      true
    );
  },
  restore(t) {
    const x = state.trash.find(y => y.id === t.dataset.id && y.kind === t.dataset.k);
    if (!x) return;
    act(
      () => {
        /* The copy goes back as it was saved, into a log normalize reads as it
         reads any log that comes in, so it is checked as an import is. */
        const id = x.id;
        const base = { ...state, trash: state.trash.filter(y => y !== x) };
        const next =
          x.kind === 'session' && !state.sessions.some(s => s.id === id)
            ? { ...base, sessions: [...state.sessions, x.data] }
            : x.kind === 'cardio' && !state.cardio.some(c => c.id === id)
              ? { ...base, cardio: [...state.cardio, x.data] }
              : x.kind === 'routine' && !state.routines.some(r => r.id === id)
                ? { ...base, routines: [...state.routines, x.data] }
                : base;
        setState(normalize(next));
      },
      { undo: true }
    );
    rerenderKeepScroll();
    // Its own Undo step, like every change, so the delete's step is not left on top for Undo to read "Nothing to undo there".
    sayWith('restored', { kind: x.kind === 'session' ? 'session' : x.kind === 'cardio' ? 'cardio' : 'routine' });
  },
  histDel(t) {
    const id = t.dataset.id;
    confirmBox(
      'Delete This Workout?',
      `Its sets leave **History**, **Stats** and your targets. It stays in **Recently Deleted** for ${TRASH_DAYS} days.`,
      'Delete',
      () => {
        act(
          () => {
            const s = state.sessions.find(x => x.id === id);
            if (s && !s.demo) toTrash('session', s);
            state.sessions = state.sessions.filter(x => x.id !== id);
          },
          { undo: true }
        );
        render();
        say('sessionDeleted');
      },
      true
    );
  }
};
