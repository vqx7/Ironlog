/* General helpers with no knowledge of training: text, ids, dates, numbers
   and a string hash. */

/* ---------- the numbers everything else is measured in ---------- */

/** The slack a comparison of two computed numbers allows for floating-point rounding. */
export const EPS = 1e-9;
/** Two loads, estimates or steps within a millionth of each other (of a
    kilogram, for a load) are the same: loads are kept in kilograms from
    numbers typed in either unit, so one load can differ in its last digits. */
export const EPS_SAME = 1e-6;
/** A share written as a percent. */
export const PERCENT = 100;
/** The scales of rounding to one decimal, to two, to three and to six. */
export const TENTHS = 10,
  HUNDREDTHS = 100,
  THOUSANDTHS = 1000,
  MILLIONTHS = 1e6;
/** Time: a second in milliseconds, a minute and an hour in seconds, a day in milliseconds, a week in days. */
export const SECOND_MS = 1000,
  MINUTE_S = 60,
  HOUR_S = 3600,
  HOUR_MIN = 60,
  DAY_MIN = 1440,
  DAY_MS = 24 * HOUR_S * SECOND_MS,
  WEEK_DAYS = 7;
/** Sunday's place in a week counted from Monday at 0, the last day. */
export const SUNDAY = WEEK_DAYS - 1;
/** The letters A to Z, as superset groups and spreadsheet columns are named. */
export const LETTERS = 26;
/** Ids and hashes are written in base 36: digits and lowercase letters. */
const ID_RADIX = 36;

/* ---------- text ---------- */

/** A span of minutes as said on screen: whole hours as hours ("1 hour", "2 hours"), anything else in minutes. */
export function minutesSaid(m: number): string {
  if (m >= HOUR_MIN && m % HOUR_MIN === 0) {
    const h = m / HOUR_MIN;
    return `${h} hour${h === 1 ? '' : 's'}`;
  }
  return `${m} minute${m === 1 ? '' : 's'}`;
}

/** A list in a sentence (V): "a and b", "a, b, and c", with the
    serial comma; max shows that many and then "and N more". */
export function andList(a?: readonly (string | number | null | undefined)[] | null, max?: number): string {
  a = (a || []).filter(x => x != null && x !== '');
  if (max && a.length > max) {
    const rest = a.length - max;
    a = [...a.slice(0, max), `${rest} more`];
  }
  return a.length <= 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1];
}

/** A new record id: UID_RANDOM random letters, then the last UID_TIME of the time. */
const UID_RANDOM = 7,
  UID_TIME = 4;
/** The letters an id's random part is made of: 32 of them, so UID_MASK takes one from a random byte with each as likely as the next. */
const UID_LETTERS = '0123456789abcdefghijklmnopqrstuv',
  UID_MASK = UID_LETTERS.length - 1;
/** A new record id, by UID_RANDOM and UID_TIME, its random part from the browser's own strong generator. */
export const uid = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(UID_RANDOM)), b => UID_LETTERS[b & UID_MASK]).join('') +
  Date.now().toString(ID_RADIX).slice(-UID_TIME);

/* ---------- dates (local) ----------
   A date is a "YYYY-MM-DD" string in the phone's own time zone, never a UTC
   instant, so a session logged at 11 pm stays on its day. */

/** A number as two digits, with a leading zero: a date's month and day, and the rest timer's seconds. */
export const pad = (n: number): string => String(n).padStart(2, '0');
/** Seconds as a timer shows them: "2:30". */
export const clockOf = (s: number): string => `${Math.floor(s / MINUTE_S)}:${pad(s % MINUTE_S)}`;

/** A Date as a date in the log's form, read in the phone's time zone. */
export const iso = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Where a date in the log's form, YYYY-MM-DD, ends its year and its month and starts its day. */
const ISO_YEAR_END = 4,
  ISO_MONTH_END = 7,
  ISO_DAY_AT = 8,
  ISO_END = 10;
/** A date's year, YYYY. */
export const yearOf = (s: string): string => s.slice(0, ISO_YEAR_END);
/** A date's month, YYYY-MM. */
export const monthOf = (s: string): string => s.slice(0, ISO_MONTH_END);
/** The date of an ISO time (YYYY-MM-DDTHH:MM:SSZ), YYYY-MM-DD. */
export const isoDateOf = (s: string): string => s.slice(0, ISO_END);
/** A date's day of the month, as a number. */
export const dayOfMonth = (s: string): number => +s.slice(ISO_DAY_AT, ISO_END);

/** A date in the log's form as a Date at midnight in the phone's time zone. */
export const parse = (s: string): Date => {
  const [a, b, c] = s.split('-');
  return new Date(+a, +b - 1, +c);
};

/** The date n days after s (before it, when n is negative), by the calendar. */
export const addDays = (s: string, n: number): string => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

/** A date's day of the week, from Monday at 0 to Sunday at SUNDAY (getDay counts from Sunday at 0). */
export const dayOfWeek = (s: string): number => (parse(s).getDay() + WEEK_DAYS - 1) % WEEK_DAYS;
/** Where weekday `wd` (Monday 0) falls in a week that starts on weekday `from`: 0 its first day, 6 its last. A fixed-weekday routine's day is a weekday, and earlier or later in the week, or a date of this week, is read from its place, not its number. */
export const weekPlace = (wd: number, from: number): number => (wd - from + WEEK_DAYS) % WEEK_DAYS;

/** The weekdays a week can start on other than Monday, as dayOfWeek counts them: 1 Tuesday to 6 Sunday. */
export const WEEK_FROM = [1, 2, 3, 4, 5, 6] as const;
/** The weekday `v` names, where a week can start on it other than Monday (WEEK_FROM); undefined for any other value. */
export const weekFromOf = (v: unknown): (typeof WEEK_FROM)[number] | undefined => WEEK_FROM.find(x => x === v);

/** The first day of the week holding date `s`, for a week that starts on weekday `from` (0 Monday to 6 Sunday, as
    dayOfWeek counts): the lifter's own week is model.ts weekStartIn, which reads the day from the log's settings. */
export const weekStartOn = (s: string, from: number): string =>
  addDays(s, -((dayOfWeek(s) - from + WEEK_DAYS) % WEEK_DAYS));

/** Whole days from a to b, from the two dates' time values. */
export const daysBetween = (a: string, b: string): number =>
  Math.round((parse(b).getTime() - parse(a).getTime()) / DAY_MS);

/** Today's date on the phone's clock, in the log's form. */
export const today = (): string => iso(new Date());

/** The last `n` of a list that pass, in their order: read from its end, so a long log costs no more than a short one. */
export function lastThat<T>(a: readonly T[], n: number, ok: (x: T) => boolean): T[] {
  const out: T[] = [];
  for (let i = a.length - 1; i >= 0 && out.length < n; i--) if (ok(a[i])) out.push(a[i]);
  return out.reverse();
}

/** Takes out of a list, in place, the items that match. */
export function removeWhere<T>(a: T[], f: (x: T) => boolean): void {
  for (let i = a.length - 1; i >= 0; i--) if (f(a[i])) a.splice(i, 1);
}

/* ---------- numbers ---------- */

/** A finite number. Not a type guard: false also means NaN or Infinity, so a
    false answer says nothing about the type. */
export const isNum = (v: unknown): boolean => typeof v === 'number' && isFinite(v);

/** A number from a number or a numeric string, else the default. */
export const numOr = <T>(v: unknown, d: T): number | T => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  // isNum is no type guard (above); the typeof says to TypeScript what it checks.
  return typeof n === 'number' && isNum(n) ? n : d;
};

/** A number kept between lo and hi, else the default kept between them. A
    null default does not come out as null: Math.max reads it as 0, so an
    unusable value comes out as 0 kept between lo and hi, as it always has
    (Number(null) is 0). */
export const clampN = (v: unknown, lo: number, hi: number, d: number | null): number => {
  const n = numOr(v, d);
  return Math.min(Math.max(Number(n), lo), hi);
};

/** A date in the log's form, YYYY-MM-DD (the shape, not whether the day
    exists). Not a type guard either: a false answer would then tell
    TypeScript the value is no string, and most strings are not dates. */
export const isDate = (v: unknown): boolean => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** A small whole number as a word, for copy that spells it ("Up to two"); past the words, the number. */
export const numWord = (n: number): string =>
  ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ??
  String(n);
/** Words as a sentence starts them, the first letter capital ("Two at most"). */
export const upFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** How many times, as copy says it ("more than twice"); past two, the number in words and "times". */
export const timesWord = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${numWord(n)} times`);
/** The shares copy says in words. */
const SHARE_WORDS: readonly (readonly [number, string])[] = [
  [1 / 2, 'half'],
  [1 / 3, 'a third'],
  [1 / 4, 'a quarter'],
  [1 / TENTHS, 'a tenth']
];
/** A share in words where copy says it so (half, a third, a quarter, a tenth), else as a percent: 0.4 is 40%. */
export function shareWords(x: number): string {
  const f = SHARE_WORDS.find(([v]) => Math.abs(v - x) < EPS);
  return f ? f[1] : `${pctOf(x)}%`;
}
/** A share as a whole percent: 0.9 is 90. */
export const pctOf = (share: number): number => Math.round(share * PERCENT);

/** Rounded to one decimal. */
export const r1 = (n: number): number => Math.round(n * TENTHS) / TENTHS;

/** Rounded to three decimals. */
export function r3(v: number): number {
  return Math.round(v * THOUSANDTHS) / THOUSANDTHS;
}

/** A number typed into a field (a comma read as the decimal point), or null. */
export function numIn(v: unknown): number | null {
  if (v === '' || v == null) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}

/** The average of a list, not empty. */
export const mean = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
/** The middle value of a list (the mean of the middle two when the count is even), or null for none. */
export function median(a: readonly number[]): number | null {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ---------- hashing ---------- */

/** cyrb53's constants (bryc, public domain): the two seeds, the two
    multipliers of the loop, the two of the final mix and its two shifts. A
    stored hash depends on every one of them, so none may change. */
const CYRB53 = {
  seed1: 0xdeadbeef,
  seed2: 0x41c6ce57,
  mul1: 2654435761,
  mul2: 1597334677,
  mix1: 2246822507,
  mix2: 3266489909,
  shift1: 16,
  shift2: 13
} as const;

/** A short, stable hash of a string: ids made from a record's content, and
    whether a sync document changed. The mixing is cyrb53's; both 32-bit
    halves are written in base 36. */
export function hashStr(str: string): string {
  const C = CYRB53;
  let h1: number = C.seed1,
    h2: number = C.seed2;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, C.mul1);
    h2 = Math.imul(h2 ^ c, C.mul2);
  }
  h1 = Math.imul(h1 ^ (h1 >>> C.shift1), C.mix1) ^ Math.imul(h2 ^ (h2 >>> C.shift2), C.mix2);
  h2 = Math.imul(h2 ^ (h2 >>> C.shift1), C.mix1) ^ Math.imul(h1 ^ (h1 >>> C.shift2), C.mix2);
  return (h2 >>> 0).toString(ID_RADIX) + (h1 >>> 0).toString(ID_RADIX);
}

/* ---------- seeded random numbers ---------- */

/** Mulberry32's constants (Tommy Ettinger, public domain): its step, its
    three shifts, the odd number of its second multiply, and 2^32, which
    scales a 32-bit result into [0, 1). The demo log depends on each. */
const MULBERRY32 = { step: 0x6d2b79f5, shift1: 15, shift2: 7, shift3: 14, odd: 61, span: 2 ** 32 } as const;

/** Mulberry32: random numbers from a seed, the same series every time for the same seed (the demo log). */
export function mulberry(a: number): () => number {
  const C = MULBERRY32;
  return function () {
    a |= 0;
    a = (a + C.step) | 0;
    let t = Math.imul(a ^ (a >>> C.shift1), 1 | a);
    t = (t + Math.imul(t ^ (t >>> C.shift2), C.odd | t)) ^ t;
    return ((t ^ (t >>> C.shift3)) >>> 0) / C.span;
  };
}

/* A record saved again under its id replaces the copy there, so one is never
   held twice: a workout in progress on another phone, kept in History at a
   first link, and then finished on its own phone under the same id (History
   must not show it twice until a reload). New ones go
   at the end, where a push puts them. */
/** Puts each item into the list by id, replacing one already there under that id. */
export function putById<T extends { id: string }>(list: T[], items: readonly T[]): void {
  for (const x of items) {
    const i = list.findIndex(y => y.id === x.id);
    if (i >= 0) list.splice(i, 1);
    list.push(x);
  }
}

/** A count and its noun: "1 set", "2 sets". */
export const count = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;
/** How often a rotation of so many days comes round, in words. */
export const everyDays = (n: number): string => (n === 1 ? 'every day' : `every ${n} days`);
