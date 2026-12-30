/* Which sections each tab has, in what order, and the choices that shape
   the screens: the accent, the volume views, the weeks the radar averages,
   the weigh-in cadence, the sheets that hold typed fields. */

import { parseJson } from './records';
import type { Settings } from './types';

/** Stats' sections, in display order: a saved fold list keeps only these, and the jump strip orders them. */
export const DSEC_KEYS: readonly string[] = ['volume', 'exercise', 'weak', 'consistency', 'body'];

// Legacy: older builds saved folds here. A fresh state still starts with these and normalize keeps the
// list, so a save keeps its shape; nothing reads it.
export const DSEC_FOLDED: readonly string[] = ['consistency', 'body'];

// Old section keys still arrive from tiles, summary rows and the coach. They
// land on the section that absorbed them, opening the matching fold inside it.
export const DSEC_ALIAS: Readonly<Record<string, string>> = {
  stalls: 'exercise',
  lift: 'exercise',
  prs: 'records',
  bests: 'records',
  weak: 'volume',
  rank: 'volume',
  trend: 'volume',
  size: 'volume',
  block: 'consistency',
  load: 'consistency'
};

/* The layout a new install starts with (V): every section folded,
   the extras hidden, and a line at the bottom of each tab that adds them
   back in one tap. Existing logs keep their own layout: these only seed a
   fresh state, and Settings > Look's "Default Layout" and "Reset Order"
   go back to them. Today leads with what a session needs (the
   workout, then the muscle map, then the week); Stats leads with Lifts.
   Plan's and Settings' own order is the code's (SECTIONS, below). */
export const DEFAULT_HIDDEN: readonly string[] = ['today:tiles', 'today:coach', 'today:body'];
const DEFAULT_ORDER: Readonly<Record<string, readonly string[]>> = {
  today: ['injuries', 'session', 'moving', 'streak', 'map', 'week', 'tiles', 'coach', 'body'],
  dash: ['toward', 'exercise', 'records', 'volume', 'body', 'consistency']
};

/** The sections of a tab hidden on a new install, as tab:key. */
export const defaultHidden = (tab: string): string[] => DEFAULT_HIDDEN.filter(k => k.startsWith(`${tab}:`));
/** A fresh copy of the default order, to store and edit. parseJson gives an unknown value;
    any, which would let anything through unchecked; the cast says what the
    copy is: DEFAULT_ORDER's shape, written out and read back. */
export const defaultOrder = (): Record<string, string[]> =>
  parseJson(JSON.stringify(DEFAULT_ORDER)) as Record<string, string[]>;

/* ---------- the layout a log holds ---------- */

/** What of a log's settings its layout is. */
type Kept = Pick<Settings, 'hidden' | 'secOrder' | 'lay'>;
/** A log's layout as the app draws it: the sections put away, as tab:key, and each tab's order where the lifter has one. */
interface Layout {
  hidden: readonly string[];
  order: Readonly<Record<string, readonly string[]>>;
}
/* What a log from before 3.1 holds without the lifter having chosen it: the orders a new install started with (3.0 has
   others), and Plan's "Weekly Sets" put away. 3.0 read such an order as never chosen for good, so a lifter who put
   "Consistency" back above "Body" saw it snap back. So they are looked past only until the lifter lays out anything here
   (settings.lay, `relayout`), and what stands from then on is theirs. Nothing is written when a log is only opened: two
   phones a build apart would each write it back their way. */
const OLD_ORDERS: Readonly<Record<string, readonly string[]>> = {
  today: ['moving', 'session', 'map', 'week', 'injuries', 'coach', 'tiles', 'body'],
  dash: ['toward', 'exercise', 'records', 'volume', 'consistency', 'body']
};
const OLD_HIDDEN: readonly string[] = ['program:pvol', 'program:schedule'];
/** The groups Settings had before its pages (3.0), each by the page it is on now: an order kept from then puts a page where the first of its groups stood. */
const OLD_GROUPS: Readonly<Record<string, string>> = {
  profile: 'you',
  general: 'you',
  timer: 'workout',
  rir: 'workout',
  layout: 'look'
};
const same = (a: readonly string[], b: readonly string[] | undefined): boolean =>
  !!b && a.length === b.length && a.every((k, i) => k === b[i]);

/** The layout a log holds (above). */
export function layoutOf(s: Kept): Layout {
  const own = Object.entries(s.secOrder).filter(([t, l]) => l.length && (s.lay || !same(l, OLD_ORDERS[t])));
  return {
    hidden: s.lay ? s.hidden : s.hidden.filter(k => !OLD_HIDDEN.includes(k)),
    order: Object.fromEntries(
      own.map(([t, l]) => [t, t === 'settings' ? [...new Set(l.map(k => OLD_GROUPS[k] ?? k))] : l])
    )
  };
}
/** The sections 3.0 can't hide: it drops them from what a log hides as it reads it, and Plan's order with them. */
const HIDE_31: readonly string[] = [
  'today:streak',
  'program:others',
  'settings:you',
  'settings:gym',
  'settings:workout',
  'settings:data',
  'settings:help'
];
/** Whether a log's layout holds what 3.0 would drop, so that the account asks for this build from then on (rowsnotes.ts). */
export const laidOutSince31 = (s: Kept): boolean =>
  !!s.secOrder['program']?.length || s.hidden.some(k => HIDE_31.includes(k));
/** Changes a log's layout: `f` is given it as drawn, and what it leaves is the lifter's own from here on. */
export function relayout(s: Kept, f: (l: { hidden: string[]; order: Record<string, string[]> }) => void): void {
  const now = layoutOf(s),
    l = {
      hidden: [...now.hidden],
      order: Object.fromEntries(Object.entries(now.order).map(([t, o]) => [t, [...o]]))
    };
  f(l);
  s.hidden = l.hidden;
  s.secOrder = l.order;
  s.lay = 1;
}

/** A tab's sections in the lifter's own order, or in the default one: every one it can show, and with `keys` those alone. */
export function orderOf(tab: string, l: Layout, keys?: readonly string[]): string[] {
  const all = SECTIONS.filter(([t]) => t === tab).map(x => x[1]);
  const order = orderKeys(l.order[tab] ?? DEFAULT_ORDER[tab] ?? all, all);
  return keys ? order.filter(k => keys.includes(k)) : order;
}

/** A saved order kept for the sections there are, each missing one placed after the one it follows. */
function orderKeys(saved: readonly string[], present: readonly string[]): string[] {
  // Each key once, at its first place, so none is saved twice.
  const order = saved.filter((k, i) => present.includes(k) && saved.indexOf(k) === i);
  present.forEach((k, i) => {
    if (order.includes(k)) return;
    const prev = present
      .slice(0, i)
      .reverse()
      .find(q => order.includes(q));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, k);
  });
  return order;
}

/* The accents Settings > Appearance offers, as a key and a label.
   Violet, Cyan and Red among them (V). Ember is the default (V: "default to the orange ember one for now"): no accent stored reads as Ember. */
export const ACCENTS: readonly (readonly [NonNullable<Settings['accent']>, string])[] = [
  ['ember', 'Ember'],
  ['blue', 'Blue'],
  ['volt', 'Volt'],
  ['pink', 'Pink'],
  ['violet', 'Violet'],
  ['cyan', 'Cyan'],
  ['red', 'Red']
];

/** The default accent, read when none is stored; choosing it again removes the stored one. */
export const ACCENT0 = 'ember';

/* The styles Settings > Appearance offers beside Standard, as a key and a label (V, 2026-11-21: Sunset Coast, a neon
   night by the sea, with a daytime palette for Light). Standard is stored as no style, so a log without one reads as it
   always did. A style brings its own colours, its accent among them, so the accent stored waits under it, unchanged. */
export const STYLES: readonly (readonly [string, string])[] = [['sunset', 'Sunset Coast']];
/** A style's name as any build stores one: a small-letter word, no longer than this. */
const STYLE_NAME = /^[a-z][a-z0-9-]{0,23}$/;
/** The style a log keeps: any build's, so a phone not yet updated never takes a newer one off the lifter's other phones; undefined for none or for what no build writes. */
export const styleKept = (v: unknown): string | undefined =>
  typeof v === 'string' && STYLE_NAME.test(v) ? v : undefined;
/** The style this build draws, as its key and its label, or null for Standard, which is also drawn for one it does not have. */
export const styleNow = (s: Pick<Settings, 'style'>): readonly [string, string] | null =>
  STYLES.find(([k]) => k === s.style) || null;

/* The weeks Stats' Muscles averages (V: one week says little about balance; 2026-12-13: a time window is not
   bloat): the last 2, 4 or 8 full weeks, 4 unless changed, kept per device. The radar, the bars and the one action
   read the same weeks, so the picture and the numbers under it never disagree. Fewer full weeks logged than chosen:
   those, said so; none yet: this week so far, said so. */
export const REGION_WKS: readonly (readonly [number, string])[] = [2, 4, 8].map(n => [n, `${n} wk`] as const);
/** The weeks Muscles averages until another is picked: the weeks the coach and Today's map read. */
export const REGION_WK_DEFAULT = 4;

/* Weigh-ins on a cadence (V: at the start, then every two weeks or so,
   the time frame the lifter's to set). Bodyweight lifts use the latest
   weigh-in, so an old one keeps counting until a new one comes in. Every 7,
   14 (the default) or 30 days, or off (Settings > Measurements); Later waits 2
   days on this device. A new install is asked on the Set up page instead. */
/** The weigh-in reminder's choices, in days, with their names; the default, BW_EVERY_DEFAULT, is kept absent, so saves from before r34 hash as before. */
export const BW_EVERY: readonly (readonly [0 | 7 | 14 | 30, string])[] = [
  [7, 'Every week'],
  [14, 'Every 2 weeks'],
  [30, 'Every month'],
  [0, 'Off']
];
/** How often the weigh-in reminder asks when it is unset, in days. */
export const BW_EVERY_DEFAULT = 14;
/** The choice a stored or chosen number of days names, kept only when it is not the default; undefined for the default or anything else. */
export function bwEveryKept(v: unknown): 0 | 7 | 30 | undefined {
  const c = BW_EVERY.find(([d]) => d === v);
  const d = c ? c[0] : undefined;
  return d === BW_EVERY_DEFAULT ? undefined : d;
}

/** The tabs whose sections keep an order and folds. */
export const SEC_TABS: readonly string[] = ['today', 'program', 'dash', 'history', 'settings'];

/* What each tab is made of, in the order the code draws it: "Edit Sections" lists these, and each moves and hides but
   for what its last word says. What keeps the way back always shows: the routine and its days, and Settings' "Look",
   where every tab's sections are. A hidden section is simply not shown; nothing stops being tracked. */
/** Each section: its tab, its key and its name; `moves` one that always shows, `hides` one that keeps its place. */
export const SECTIONS: readonly (readonly [tab: string, key: string, name: string, only?: 'moves' | 'hides'])[] = [
  ['today', 'injuries', 'Injuries'],
  ['today', 'session', 'Workout Preview'],
  ['today', 'moving', 'Lifts Moving Up'],
  ['today', 'streak', 'Streak'],
  ['today', 'map', 'Muscle Map'],
  ['today', 'week', 'This Week'],
  ['today', 'tiles', 'At a Glance'],
  ['today', 'coach', 'Coach'],
  ['today', 'body', 'Body'],
  ['program', 'routine', 'Routine', 'moves'],
  ['program', 'days', 'Days', 'moves'],
  ['program', 'schedule', 'Schedule'],
  ['program', 'pvol', 'Weekly Sets'],
  ['program', 'library', 'Exercise Library'],
  ['program', 'others', 'Other Routines'],
  ['dash', 'toward', 'Work Toward'],
  ['dash', 'exercise', 'Strength'],
  ['dash', 'records', 'Records'],
  ['dash', 'volume', 'Muscles'],
  ['dash', 'consistency', 'Consistency'],
  ['dash', 'body', 'Body'],
  ['history', 'cardio', 'Cardio and Mobility', 'hides'],
  ['history', 'trash', 'Recently Deleted', 'hides'],
  ['settings', 'you', 'You'],
  ['settings', 'gym', 'Your Gym'],
  ['settings', 'workout', 'Workout'],
  ['settings', 'look', 'Look', 'moves'],
  ['settings', 'data', 'Your Data'],
  ['settings', 'help', 'Help'],
  ['settings', 'more', 'More'],
  ['settings', 'rir', 'Reps in Reserve', 'hides'],
  ['settings', 'bands', 'Weekly Set Targets', 'hides']
];
/** Each hideable section: its tab, its key and its name. */
export const HIDEABLE: readonly (readonly [string, string, string])[] = SECTIONS.flatMap(([t, k, name, only]) =>
  only === 'moves' ? [] : [[t, k, name] as const]
);
/** The hidden sections a tab's foot offers: its hideable ones that are hidden, each that would show nothing now left out (`live` says which have something to show). */
export function moreList(
  tab: string,
  hidden: readonly string[],
  live: Readonly<Record<string, () => boolean>>
): (readonly [string, string, string])[] {
  return HIDEABLE.filter(([t, k]) => {
    const has = live[t + ':' + k];
    return t === tab && hidden.includes(t + ':' + k) && (!has || has());
  });
}
/** The hideable sections as tab:key. */
export const HIDEABLE_KEYS: ReadonlySet<string> = new Set(HIDEABLE.map(([t, k]) => t + ':' + k));
/** Sections a log may say are hidden: those, and one once hideable that is part of a page now, kept in a log that has it for the older builds that read it. */
export const HIDDEN_KEPT: ReadonlySet<string> = new Set([...HIDEABLE_KEYS, 'settings:timer']);
/** The tabs with sections, by the names their buttons have. */
export const HIDE_TABS: readonly (readonly [string, string])[] = [
  ['today', 'Today'],
  ['program', 'Plan'],
  ['dash', 'Stats'],
  ['history', 'History'],
  ['settings', 'Settings']
];

/* This block vs last on Stats: its lengths, here beside the other kept choices (bwEveryKept) so normalize
   reads them; the blocks themselves are blocksIn (weeks.ts). */
/** Weeks a block runs when the lifter has not picked (Rogerson 2024: a deload about every 5.6 weeks). */
export const BLOCK_WEEKS_DEFAULT = 6;
/** The block lengths a lifter can pick on Stats, with Auto. */
export const BLOCK_WEEKS: readonly ('auto' | 4 | 5 | 6 | 8)[] = ['auto', 4, 5, 6, 8];
/** A block length as kept in settings: one of the choices, the default kept absent so older saves hash as before. */
export function blockWeeksKept(v: unknown): 'auto' | 4 | 5 | 8 | undefined {
  const c = BLOCK_WEEKS.find(x => x === v);
  return c === undefined || c === BLOCK_WEEKS_DEFAULT ? undefined : c;
}
