/* One setting, one row: how each setting a lifter changes where it stands is read and kept (SETTINGS), and the rows
   Settings draws them with. A row carries its name, and the name it went by before where that was another, so the search
   finds it by either (settings.ts). Every change goes through `setTo`: one save, with Undo where a log would read
   differently after it. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { act } from './act';
import { bwEvery } from './bwnudge';
import { HARD_RIR } from './formulas';
import { ACCENT0, ACCENTS, STYLES, bwEveryKept, styleNow } from './layout';
import { appU, barKg, fmtWApp, prof, pushes, typedBoundApp, weekFrom } from './live';
import { rerenderKeepScroll } from './page';
import { PROF_DAYS, PROF_EXP, PROF_GOALS, profClean } from './profile';
import { LIMITS } from './records';
import { effName, effShow, halfLbl, rirScale } from './effort';
import { state } from './store';
import { primeAudio, stopTimer, timerRefresh, wakeOff, wakeOn } from './timer';
import { say, sayWith } from './toast';
import type { FixedId } from './messages';
import type { Settings } from './types';
import { numIn, weekFromOf } from './util';
import { choiceRow, fieldValue, rowHead, switchRow } from './view';
import type { Part } from './view';
import { adjOn, appAsk, holdsChanged, unitWords } from './worksets';

/* ---------- the settings ---------- */

/** A setting: what is chosen now, as text ('on' or nothing for a switch), what a choice keeps, and what follows it. */
interface Setting {
  now(): string;
  keep(v: string): void;
  undo?: true;
  then?(v: string): void;
}
/** A switch the log always holds. */
const held = (k: 'timerSound' | 'timerCompact' | 'autoDone' | 'wakeLock', then?: (v: string) => void): Setting => ({
  now: () => (state.settings[k] ? 'on' : ''),
  keep(v) {
    state.settings[k] = !!v;
  },
  ...(then ? { then } : {})
});
/** A switch that is off until turned on, and kept only then. */
const offFirst = (k: 'askedShow' | 'rirAsk' | 'rirHalf', more: Partial<Setting> = {}): Setting => ({
  now: () => (state.settings[k] ? 'on' : ''),
  keep(v) {
    if (v) state.settings[k] = true;
    else delete state.settings[k];
  },
  ...more
});
/** A switch that is on until turned off, and kept only then. */
const onFirst = (k: 'push' | 'autoAdj', now: () => boolean, after?: () => void): Setting => ({
  now: () => (now() ? 'on' : ''),
  keep(v) {
    if (v) delete state.settings[k];
    else state.settings[k] = false;
    after?.();
  }
});
/** One of Your Training's three answers: the one chosen, tapped again, takes it back. */
const training = (k: 'goal' | 'exp' | 'days'): Setting => ({
  now: () => String(prof()[k] ?? ''),
  keep(v) {
    const { [k]: was, ...rest } = prof(),
      np = profClean({ ...rest, ...(v === String(was ?? '') ? {} : { [k]: k === 'days' ? Number(v) : v }) });
    if (np) state.settings.profile = np;
    else delete state.settings.profile;
  },
  undo: true
});
/** Whether a word is an accent the app draws. */
const isAccent = (v: string): v is NonNullable<Settings['accent']> => ACCENTS.some(([k]) => k === v);
/** The number a field holds, between two bounds, or null where it is empty or no number. */
const between = (v: string, lo: number, hi: number): number | null => {
  const n = numIn(v);
  return n == null ? null : Math.min(Math.max(n, lo), hi);
};
const RIR_SAID: Readonly<Record<string, FixedId>> = { on: 'rirModeOn', cal: 'rirModeCal', off: 'rirModeOff' };

/** Every setting changed where it stands, by the name its row carries. */
const SETTINGS: Readonly<Record<string, Setting>> = {
  goal: training('goal'),
  exp: training('exp'),
  days: training('days'),
  timeBudget: {
    now: () => String(state.settings.timeBudget ?? ''),
    keep(v) {
      const [lo, hi] = LIMITS.budgetMin,
        n = numIn(v);
      state.settings.timeBudget = n == null || n < lo ? null : Math.min(Math.round(n), hi);
    }
  },
  weekFrom: {
    now: () => String(weekFrom()),
    keep(v) {
      const w = weekFromOf(Number(v));
      if (w) state.settings.weekFrom = w;
      else delete state.settings.weekFrom;
    }
  },
  push: onFirst('push', pushes, holdsChanged),
  bwGoalPct: {
    now: () => String(state.settings.bwGoalPct ?? ''),
    keep(v) {
      state.settings.bwGoalPct = between(v, -LIMITS.bwRatePct, LIMITS.bwRatePct);
    }
  },
  bwEvery: {
    now: () => String(bwEvery()),
    keep(v) {
      const k = bwEveryKept(Number(v));
      if (k !== undefined) state.settings.bwEvery = k;
      else delete state.settings.bwEvery;
    }
  },
  unit: {
    now: appU,
    keep(v) {
      state.settings.unit = v === 'kg' ? 'kg' : 'lb';
    },
    then: unitWords
  },
  barKg: {
    now: () => fmtWApp(barKg()),
    // Within the bar's bound in kilograms, the one a save keeps, and with the unit its field shows it in, the app's.
    keep(v) {
      const n = numIn(v);
      state.settings.barKg = n == null || n <= 0 ? null : typedBoundApp(n, LIMITS.barKg);
      if (state.settings.barKg != null) state.settings.barU = appU();
      else delete state.settings.barU;
    }
  },
  timerMode: {
    now: () => state.settings.timerMode,
    keep(v) {
      state.settings.timerMode = v === 'manual' || v === 'off' ? v : 'auto';
    },
    then(v) {
      if (v === 'off') stopTimer();
    }
  },
  timerSound: held('timerSound', v => {
    if (v) primeAudio();
  }),
  timerCompact: held('timerCompact', timerRefresh),
  wakeLock: held('wakeLock', v => {
    if (v && state.draft) wakeOn();
    else if (!v) wakeOff();
  }),
  autoDone: held('autoDone'),
  autoAdj: onFirst('autoAdj', adjOn),
  // The workout open follows it at once: a move the app made on its next sets is taken back.
  fillFrom: {
    now: () => state.settings.fillFrom ?? 'asked',
    keep(v) {
      if (v === 'mine') state.settings.fillFrom = 'mine';
      else delete state.settings.fillFrom;
      for (const b of state.draft?.ex ?? []) appAsk(b);
    }
  },
  rirMode: {
    now: () => state.settings.rirMode,
    keep(v) {
      state.settings.rirMode = v === 'off' || v === 'cal' ? v : 'on';
    },
    then(v) {
      const id = RIR_SAID[v];
      if (id) say(id);
    }
  },
  rirScale: {
    now: rirScale,
    keep(v) {
      if (v === 'half' || v === 'rpe') state.settings.rirScale = v;
      else delete state.settings.rirScale;
    }
  },
  rirAsk: offFirst('rirAsk'),
  rirHalf: offFirst('rirHalf', {
    undo: true,
    then(v) {
      if (v) sayWith('halfCounts', { label: halfLbl() });
      else
        sayWith('onlyHardCounts', {
          effort: `${effName()} ${effShow(HARD_RIR)} ${rirScale() === 'rpe' ? 'or more' : 'or less'}`
        });
    }
  }),
  todayStart: {
    now: () => state.settings.todayStart ?? 'plan',
    keep(v) {
      if (v === 'free') state.settings.todayStart = 'free';
      else delete state.settings.todayStart;
    }
  },
  askedShow: offFirst('askedShow'),
  theme: {
    now: () => state.settings.theme,
    keep(v) {
      state.settings.theme = v === 'dark' || v === 'light' ? v : 'system';
    }
  },
  // Standard takes the style off, so the accent stored under it shows again as it was.
  style: {
    now: () => styleNow(state.settings)?.[0] ?? '',
    keep(v) {
      const st = STYLES.find(([k]) => k === v);
      if (st) state.settings.style = st[0];
      else delete state.settings.style;
    }
  },
  accent: {
    now: () => state.settings.accent ?? ACCENT0,
    keep(v) {
      if (v === ACCENT0 || !isAccent(v)) delete state.settings.accent;
      else state.settings.accent = v;
    }
  }
};

/** Keeps a choice: whether `k` is a setting changed so. */
export function setTo(k: string, v: string): boolean {
  const s = SETTINGS[k];
  if (!s) return false;
  act(() => s.keep(v), { core: true, ...(s.undo ? { undo: true } : {}) });
  s.then?.(v);
  rerenderKeepScroll();
  return true;
}
const nowOf = (k: string): string => SETTINGS[k]?.now() ?? '';

/* ---------- the rows ---------- */

/** A row of Settings: the key it is opened at, its name, the names it went by before, and its drawing. */
export interface SetRow {
  id: string;
  name: string;
  was: string;
  draw: Part;
  /** The hideable section it is of (layout.ts HIDEABLE), where it is one's. */
  sec?: string | undefined;
}
/** Rows on one surface, under a small heading where they have one. */
export interface SetList {
  title?: string | undefined;
  rows: readonly (SetRow | null)[];
  /** What stands over them and under them: lines or buttons of the list's own. */
  before?: Part | undefined;
  after?: Part | undefined;
}
/** What a row says beside its name: a line under it, more behind its i, the names it went by, and whether it can't be changed now. */
interface Said {
  sub?: Part | undefined;
  tip?: string | undefined;
  was?: string | undefined;
  off?: boolean | undefined;
}
/** The choices of a row: what each keeps, and its words. */
type Choices = readonly (readonly [string, string])[];

/** Any drawing as a row the search finds. */
export const setRow = (id: string, name: string, draw: Part, was = ''): SetRow => ({ id, name, was, draw });
/** What the search hears of a row besides its name: the line under it, its choices, and the everyday words for it. */
const heard = (o: Said, list: Choices = []): string =>
  [o.was ?? '', typeof o.sub === 'string' ? o.sub : '', ...list.map(([, l]) => l)].join(' ');
/** A setting switched on or off. */
export function setSwitch(k: string, name: string, o: Said = {}): SetRow {
  const on = !!nowOf(k);
  return setRow(
    k,
    name,
    switchRow(name, on, 'setTo', { sub: o.sub, tip: o.tip, off: o.off, data: { s: k, v: on ? '' : 'on' } }),
    heard(o)
  );
}
/** A setting that is one of a few, all in sight. */
export function setChoice(k: string, name: string, list: Choices, o: Said = {}): SetRow {
  return setRow(
    k,
    name,
    choiceRow(name, 'setTo', list, nowOf(k), { s: k }, { sub: o.sub, tip: o.tip }),
    heard(o, list)
  );
}
/** A setting picked from the phone's own menu. */
export function setMenu(k: string, name: string, list: Choices, o: Said = {}): SetRow {
  const now = nowOf(k);
  return setRow(
    k,
    name,
    html`<div class="nav inr">${rowHead(name, o)}<select data-set=${k} aria-label=${name}>${list.map(
      ([v, l]) => html`<option value=${v} .selected=${live(v === now)}>${l}</option>`
    )}</select></div>`,
    heard(o, list)
  );
}
/** One small field of a row: its name to a screen reader, what it holds, what shows while it is empty, and the attribute its change is read by. */
export function smallBox(
  name: string,
  value: string,
  empty: string,
  at: { set?: string; gym?: string; bind?: string }
): TemplateResult {
  return html`<input type="text" inputmode="decimal" autocomplete="off" data-set=${at.set ?? nothing} data-gym=${at.gym ?? nothing} data-bind=${at.bind ?? nothing} aria-label=${name} .value=${fieldValue(value)} placeholder=${empty}>`;
}
/** A row with fields at its right. */
export const boxRow = (name: string, boxes: Part, o: Said = {}): TemplateResult =>
  html`<div class="nav inr">${rowHead(name, o)}<span class="boxes">${boxes}</span></div>`;
/** A setting typed where it stands. */
export const setBox = (k: string, name: string, empty: string, o: Said = {}): SetRow =>
  setRow(k, name, boxRow(name, smallBox(name, nowOf(k), empty, { set: k }), o), o.was);

/** The profile's choices as a row reads them. */
export const TRAINING: Readonly<Record<'goal' | 'exp' | 'days', Choices>> = {
  goal: PROF_GOALS,
  exp: PROF_EXP,
  days: PROF_DAYS.map(d => [String(d), String(d)] as const)
};
