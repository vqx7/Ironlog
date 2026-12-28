/* Today's messages: at most one at a time, in one place on its card, the first of NOTICES that has something to say. Each
   is declared here once: what has to be true, its words, what its buttons do, and how it is put off with ✕. An injury has
   a section of its own instead, and an update its bar (update.ts). */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { APP_NAME } from './config';
import { act } from './act';
import {
  activeRoutine,
  bodyU,
  EX,
  exName,
  fmtBody,
  freeMode,
  lapsed,
  lighterOffer,
  logGap,
  todayCard,
  weekSlots,
  weekStart
} from './live';
import { bwEvery } from './settings';
import { DEMO_WEEKS } from './importing';
import { FULL_LOOK } from './weeks';
import { addDays, daysBetween, dayOfWeek, today, WEEK_DAYS } from './util';
import { fmtDate, WEEKDAYS } from './format';
import { noLog } from './display';
import { withSpan } from './breaks';
import type { Card } from './due';
import { CARRY_ICON, CLOCK_ICON, DELOAD_ICON, PERSON_ICON, WARN_ICON, X_ICON } from './icons';
import { acct, cloud, state } from './store';
import {
  ACCT_LATER,
  BWSNOOZE_KEY,
  DELOAD_ASK_KEY,
  ICON_NOTE,
  INSTALL_LATER,
  NUDGE_KEY,
  PHOTO_ASKED,
  device,
  prefGet,
  prefSet
} from './storage';
import { cloudChecked } from './sync';
import { AUTH } from './providers';
import { photoUrl } from './photo';
import { canInstallHere, installKind, isStandalone } from './env';
import { parseJson, rec } from './records';
import { rerenderKeepScroll } from './page';
import { sayWith } from './toast';
import { updateShowing } from './update';
import { markup } from './view';

/** One message: its name, its kind's colour (a class) and icon, what it says, its buttons, and the action its ✕ does; none where it can't be put off. */
interface Notice {
  k: string;
  cls: 'k-volt' | 'k-deload' | 'k-time' | 'k-inj';
  icon: string;
  title: string;
  sub?: string | undefined;
  go: TemplateResult[];
  x?: string | undefined;
}

/* ---------- put off ---------- */

/** How long a message put off with ✕ waits before it may ask again: two weeks, then eight, then never. Starting points, from no study. */
const WAITS = [2 * WEEK_DAYS, 8 * WEEK_DAYS] as const;
/** The messages put off on this device: each by its name, how often and the date it may ask again ('' for never). */
function putOffs(): Record<string, [number, string]> {
  const out: Record<string, [number, string]> = {};
  try {
    for (const [k, v] of Object.entries(rec(parseJson(prefGet(NUDGE_KEY) || '{}')) ?? {}))
      if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'string') out[k] = [v[0], v[1]];
  } catch (e) {
    // A damaged note puts nothing off.
  }
  return out;
}
/** Whether a message is put off today. */
export function isOff(k: string): boolean {
  const [, until] = putOffs()[k] ?? [0, null];
  return until != null && (until === '' || until > today());
}
/** Puts a message off: for the days given, else for the next of WAITS, or for good once they are used up (or at once, 'ever'). */
export function putOff(k: string, days?: number | 'ever'): void {
  const all = putOffs(),
    n = (all[k]?.[0] ?? 0) + 1,
    wait = days === 'ever' ? undefined : (days ?? WAITS[n - 1]);
  prefSet(NUDGE_KEY, JSON.stringify({ ...all, [k]: [n, wait ? addDays(today(), wait) : ''] }));
}

/* ---------- the messages ---------- */

/** A message's button: its action, its words, and the data the action reads. */
const button = (
  act: string,
  label: string,
  data: { di?: number; part?: 1 | 2; k?: string; mode?: string; ex?: string | undefined } = {}
): TemplateResult =>
  html`<button type="button" class="btn sm" data-act=${act} data-day=${data.di ?? nothing} data-part=${data.part === 2 ? '2' : nothing} data-k=${data.k ?? nothing} data-mode=${data.mode ?? nothing} data-ex=${data.ex ?? nothing}>${label}</button>`;

/** Whether the log holds a workout of the lifter's own. */
const own = (): boolean => state.sessions.some(x => !x.demo);

/** A log that isn't being saved, on this phone or to the account. */
function trouble(): Notice | null {
  const icon = WARN_ICON;
  if (!device.ok)
    return {
      k: 'phone',
      cls: 'k-inj',
      icon,
      title: 'Not saving on this phone',
      sub: 'Save a copy now, then free up space.',
      go: [button('export', 'Export Backup')]
    };
  if (!cloud.on || cloud.status !== 'offline' || !cloud.err) return null;
  return {
    k: 'account',
    cls: 'k-inj',
    icon,
    title: 'Not saving to your account',
    sub: 'Your log is safe on this phone.',
    go: [button('syncNow', 'Try Again'), button('goBackup', 'See Why')]
  };
}

/** The demo's log, before a lifter has begun: what it is, and the way out of it. */
function demo(): Notice | null {
  if (state.settings.onboarded || !cloudChecked || own() || !state.sessions.length) return null;
  return {
    k: 'demo',
    cls: 'k-time',
    icon: CLOCK_ICON,
    title: 'This is demo data',
    sub: `${DEMO_WEEKS} weeks of made-up workouts, none of them yours.`,
    go: [button('demoStart', 'Clear Demo and Set Up')]
  };
}

/** A workout still to do from earlier in the week, which the card holds: let it go, or do today's own first. */
function moved(c: Card): Notice | null {
  if (c.from == null) return null;
  const wd = dayOfWeek(today()),
    mine = todayCard({ di: wd }, false);
  // Today's own, where it is still to do.
  const due = mine.k === 'ready' && weekSlots(activeRoutine()).some(x => x.di === wd && !x.doneOn);
  return {
    k: 'moved',
    cls: 'k-volt',
    icon: CARRY_ICON,
    title: `Moved from ${WEEKDAYS[c.from]}`,
    sub: due ? `${mine.day.name} waits until this one is done.` : undefined,
    go: [
      button('skipIt', 'Skip It', { di: c.di, part: c.part }),
      ...(due ? [button('todayOwn', `Do ${mine.day.name}`, { di: wd, part: mine.part })] : [])
    ]
  };
}

/** The time since anything was logged, in weeks. */
const weeksSince = (days: number): number => Math.floor(days / WEEK_DAYS);
/** Whether Today is asking about a gap in the log: asked once a gap. */
export function gapAsked(): boolean {
  const g = logGap();
  return !!g && !isOff(`gap:${g.last}`);
}
/** Two weeks or more with nothing logged and no break set: rested, or trained and not logged. */
function away(): Notice | null {
  const g = logGap();
  if (!g || !gapAsked()) return null;
  return {
    k: `gap:${g.last}`,
    cls: 'k-time',
    icon: CLOCK_ICON,
    title: `${weeksSince(g.days)} weeks since your last workout`,
    sub: 'Did you train and not log it?',
    go: [button('gapRested', 'I Rested'), button('pastOpen', 'Log a Workout')],
    x: 'gapNo'
  };
}

/** A workout of the split not done whole for weeks. */
function left(c: Card): Notice | null {
  if (c.k !== 'ready') return null;
  const l = lapsed();
  if (!l || (l.di === c.di && l.part === c.part)) return null;
  const k = `split:${activeRoutine().days[l.di].id}:${l.part}:${l.last}`;
  if (isOff(k)) return null;
  return {
    k,
    cls: 'k-volt',
    icon: CLOCK_ICON,
    title: `Last full ${l.name}: ${weeksSince(l.days)} weeks ago`,
    sub: 'Do it today?',
    go: [button('todayOwn', `Do ${l.name}`, { di: l.di, part: l.part })],
    x: 'nudgeNo'
  };
}

/** A lighter week after a long run of full ones, with little to show for it. Put off, it waits for the next break. */
function lighter(c: Card): Notice | null {
  if (c.k !== 'ready') return null;
  const due = lighterOffer();
  // The lifts going down at once are the coach's to say, with what they are.
  if (due?.k !== 'weeks') return null;
  const no = prefGet(DELOAD_ASK_KEY);
  if (no && no >= addDays(weekStart(today()), -WEEK_DAYS * due.n)) return null;
  return {
    k: 'lighter',
    cls: 'k-deload',
    icon: DELOAD_ICON,
    title: 'A lighter week?',
    sub: `${due.n >= FULL_LOOK ? `${FULL_LOOK}+` : due.n} full weeks without one. Take one if you feel run down.`,
    go: [button('brkOpen', 'Plan', { k: 'deload' })],
    x: 'deloadAskNo'
  };
}

/* A weigh-in, as often as Settings asks; and a first one where a lift that counts it is planned or was done, for without it
   such a lift counts the weight added alone. */
/** A bodyweight due, or null. */
function weighIn(c: Card): Notice | null {
  if (c.k === 'resting') return null;
  const n = bwEvery(),
    t = today(),
    z = prefGet(BWSNOOZE_KEY);
  if (!n || (z && z > t)) return null;
  const ask = (title: string, sub: string, ex?: string): Notice => ({
    k: 'weight',
    cls: 'k-time',
    icon: CLOCK_ICON,
    title,
    sub,
    go: [button('bwOpen', 'Add', { ex })],
    x: 'bwLater'
  });
  let last: (typeof state.bodyweights)[number] | null = null;
  for (const x of state.bodyweights) if (!last || x.date > last.date) last = x;
  if (last) {
    const ago = daysBetween(last.date, t);
    return ago >= n && !noLog() ? ask('Weigh-in due', `Last ${fmtBody(last.kg)} ${bodyU()}, ${ago} days ago.`) : null;
  }
  const R = activeRoutine();
  const planned = freeMode()
    ? null
    : (R.days.flatMap((d, i) => d.items.flatMap(it => (EX(it.exId).bw ? [{ id: it.exId, i }] : [])))[0] ?? null);
  const done = state.sessions.flatMap(s => (s.demo ? [] : s.ex)).find(b => EX(b.exId).bw)?.exId;
  const id = planned?.id ?? done;
  if (!id) return null;
  const on = planned && R.schedule === 'weekly' ? ` on ${WEEKDAYS[planned.i]}` : '';
  return ask('Your bodyweight?', `${exName(id)}${on} counts it.`, id);
}

/* The rest, one line each, once a log or an account makes it worth a word: the new icon (an iPhone keeps the one it was
   added with, and taking the app off to add it again takes the log with it, so it is said once with the safe steps), an
   account, the app itself in a browser, and a photo. In a browser the app comes before the account until the tab holds a
   log of the lifter's own: Safari clears a tab's log after a week away, and an account keeps it. */
/** The new icon, on an iPhone that has the old one. */
function newIcon(): Notice | null {
  if (!window.IRONLOG_APP || prefGet(ICON_NOTE)) return null;
  if (!device.hadLog || !isStandalone() || !/^ios/.test(installKind())) {
    // Not due here: noted, so it is never asked again (refused storage asks again next time, which is harmless).
    prefSet(ICON_NOTE, '1');
    return null;
  }
  return {
    k: 'icon',
    cls: 'k-time',
    icon: CLOCK_ICON,
    title: 'New app icon',
    sub: `Your home screen keeps the old one until ${APP_NAME} is added again.`,
    go: [button('iconHow', 'How')],
    x: 'iconLater'
  };
}
/** An account, while the log is on this phone alone. */
function account(): Notice | null {
  // Asked once there is a workout to keep.
  if (!AUTH() || !acct.checked || acct.user || cloud.on || !own() || prefGet(ACCT_LATER)) return null;
  return {
    k: 'signup',
    cls: 'k-time',
    icon: PERSON_ICON,
    title: 'Only on this phone',
    sub: 'An account keeps your log safe.',
    go: [button('acctOpen', 'Create Account', { mode: 'signup' })],
    x: 'acctLater'
  };
}
/** The app itself, in a browser that can install it. */
function install(): Notice | null {
  if (!canInstallHere() || prefGet(INSTALL_LATER)) return null;
  const ios = /^ios/.test(installKind());
  return {
    k: 'install',
    cls: 'k-time',
    icon: PERSON_ICON,
    title: 'Get the app',
    sub: `${APP_NAME} on your home screen, one tap away.`,
    go: [button('install', ios ? 'Add to Home Screen' : 'Install')],
    x: 'installLater'
  };
}
/** A photo for the menu button, once there is an account. */
function photo(): Notice | null {
  if (!AUTH() || !acct.checked || !acct.user || !state.settings.onboarded) return null;
  if (prefGet(PHOTO_ASKED) || photoUrl() || state.sessions.some(x => x.demo)) return null;
  return {
    k: 'photo',
    cls: 'k-time',
    icon: PERSON_ICON,
    title: 'Add a profile photo',
    sub: 'It shows at the top right.',
    go: [html`<label class="btn sm">Add Photo<input type="file" accept="image/*" data-photo hidden></label>`],
    x: 'photoLater'
  };
}
/** The first of the quiet ones, none while the update bar shows: two things to do at once, and the second is not read. */
function rest(): Notice | null {
  if (updateShowing()) return null;
  for (const n of own() ? [newIcon, account, install, photo] : [install, newIcon, account, photo]) {
    const said = n();
    if (said) return said;
  }
  return null;
}

/** Every message, the most pressing first: time away before a moved workout, since what the gap was decides whether anything was missed. */
const NOTICES: readonly ((c: Card) => Notice | null)[] = [trouble, demo, away, moved, left, lighter, weighIn, rest];

/** The message on Today's card, or nothing. */
export function noticePart(c: Card): TemplateResult | typeof nothing {
  for (const read of NOTICES) {
    const n = read(c);
    if (n)
      return html`<div class=${`msg ${n.cls}`} id="notice" data-k=${n.k}><span class="kic">${markup(n.icon)}</span><div class="t"><b>${n.title}</b>${n.sub ?? nothing}</div>${
        n.x
          ? html`<button type="button" class="x" data-act=${n.x} data-k=${n.k} aria-label="Not Now">${markup(X_ICON)}</button>`
          : nothing
      }<div class="bs">${n.go}</div></div>`;
  }
  return nothing;
}

/** The messages' own taps. */
export const NOTICE_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  /** "I Rested": the days since the last workout, to yesterday, as rest. */
  gapRested() {
    const g = logGap();
    if (!g) return;
    const from = addDays(g.last, 1),
      to = addDays(today(), -1);
    act(
      () => {
        state.breaks = withSpan(state.breaks || [], { k: 'rest', from, to });
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('restedThen', { from: fmtDate(from), to: fmtDate(to) });
  },
  gapNo(t) {
    putOff(t.dataset.k ?? '', 'ever');
    rerenderKeepScroll();
  },
  nudgeNo(t) {
    putOff(t.dataset.k ?? '');
    rerenderKeepScroll();
  },
  bwLater() {
    prefSet(BWSNOOZE_KEY, addDays(today(), 2));
    rerenderKeepScroll();
  }
};
