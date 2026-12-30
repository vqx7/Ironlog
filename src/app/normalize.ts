/* The log as every build reads it: normalize() rebuilds a
   whole save from what it can trust, field by field, so a backup, a cloud
   document or a half-written save never reaches the screens in a shape they
   cannot draw. Sync rests on it writing the same bytes for the same data on
   every phone and every build: tests/r56.js holds it to the build before the
   move, key order included, and tests/seams.js and tests/migration.js to
   every build since r11. The routine a new install starts with, and the
   signatures that tell a ready-made routine from one of the lifter's own,
   live here too, since the log's fresh state is made from them. */

import type {
  Asked,
  Bodyweight,
  Break,
  CardioEntry,
  Day,
  DraftBlock,
  DraftSet,
  Ease,
  Exercise,
  Goal,
  GoalMet,
  Injury,
  LineMark,
  LoggedSet,
  MachineKind,
  Measurement,
  MuscleKey,
  Plan,
  PlanItem,
  Routine,
  Session,
  SessionEx,
  SetLine,
  SetPlan,
  Settings,
  Unit,
  WarmUp,
  WeekPlan
} from './types';
import type { DraftLike } from './session';
import { machineKeys } from './model';
import type { State } from './store';
import {
  addDays,
  clampN,
  hashStr,
  isDate,
  isNum,
  numOr,
  r1,
  r3,
  HUNDREDTHS,
  WEEK_DAYS,
  SUNDAY,
  weekFromOf
} from './util';
import { LB, unitOnGrid } from './units';
import {
  BANDS,
  CARDIO,
  CWHEN,
  EQUIP,
  JK,
  MEAS,
  MK,
  NEW_MUSCLES_V5,
  LIB_EQUIP_BEFORE,
  LIB_NAMES_BEFORE,
  LIB_NOTES_BEFORE,
  libExercises,
  onMachines
} from './library';
import {
  DAYS,
  MAX_DAYS,
  TEMPLATES,
  defaultRoutine,
  fixSupersets,
  routineFromTemplate,
  routineSig,
  templateSigsBefore,
  DEFAULT_PLAN
} from './routines';
import type { NewRoutine } from './routines';
import {
  BW_MAX_KG,
  EXTRA_KEYS,
  EXTRA_MAX,
  KNOWN_CARDIO,
  KNOWN_ITEM,
  KNOWN_MEAS,
  KNOWN_BLOCK,
  KNOWN_SEX,
  KNOWN_SESS,
  KNOWN_SET,
  KNOWN_DAY,
  MEAS_MAX_CM,
  STATE_VERSION,
  TRASH_BYTES,
  TRASH_MAX,
  cleanCal,
  cleanChk,
  cleanTgt,
  did,
  fixId,
  okExtraKey,
  okSess,
  picIds,
  safeKey,
  arr,
  trashKind,
  parseJson,
  rec,
  LIMITS,
  EFFORT_TOP,
  V_PER_SIDE,
  V_NEW_MUSCLES,
  sessCmp
} from './records';
import type { Rec, Trashed } from './records';
import { gymClean } from './gym';
import { skipOf, sortedBreaks, spanOf, withGaps, withSpan } from './breaks';
import { profClean } from './profile';
import { ownBand } from './targets';
import { canon, oneSession, sameRecord } from './merge';
import { cleanName, keptName, sameExOnce } from './machines';
import {
  DEFAULT_HIDDEN,
  DSEC_FOLDED,
  DSEC_KEYS,
  HIDDEN_KEPT,
  SEC_TABS,
  defaultOrder,
  bwEveryKept,
  blockWeeksKept,
  styleKept
} from './layout';
import { isMain, isWork, extrasOf } from './setkinds';
import type { LoadIn } from './types';

declare global {
  interface Window {
    /** The routine a suite starts a new install with (tests/h.js); nothing else sets it. */
    IRONLOG_STARTER?: string | undefined;
  }
}

/* ---------- reading what came in ---------- */

/* Raw input is read through the readers in records.ts (rec, arr) and the
   one below, so the casts an unknown value needs are in those alone. */

/* An object's own fields, spread as `{...v}` spreads any value (a string's
   letters, an array's entries, nothing for a number, a boolean or null), so a
   field that arrives as the wrong type is read as every build reads it.
   Spreading is defined for every value; TypeScript asks for an object, hence
   the cast. */
const spread = (v: unknown): Rec => ({ ...(v as Rec) });

/** Whether a value is one of a list of words (`list.includes(v)` before the move: a non-string never matches). */
const oneOf = (v: unknown, list: readonly string[]): boolean => typeof v === 'string' && list.includes(v);

/** A muscle or a joint key: `MK.includes(v)` and `JK.includes(v)` before the move, which match a string alone. */
const MK_SET: ReadonlySet<string> = new Set(MK);
const JK_SET: ReadonlySet<string> = new Set(JK);
const isMuscle = (v: unknown): boolean => typeof v === 'string' && MK_SET.has(v);
const isMuscleOrJoint = (v: unknown): boolean => typeof v === 'string' && (MK_SET.has(v) || JK_SET.has(v));
const NEW_V5: ReadonlySet<string> = new Set(NEW_MUSCLES_V5);
/** A cardio kind, and when it sat against the lifting: one of the lists' keys (not any key an Object has, nor a list). */
const CARDIO_KINDS: ReadonlySet<string> = new Set(CARDIO.map(c => c[0]));
const CARDIO_WHENS: ReadonlySet<string> = new Set(CWHEN.map(c => c[0]));
/** A time a Date can hold: a whole number of milliseconds after 1970, within what Date represents. */
const isTime = (t: number): boolean => Number.isInteger(t) && t > 0 && t <= MAX_TIME;
/** The latest time a Date can hold, in milliseconds after 1970 (ECMAScript: 10^8 days). */
const MAX_TIME = 8.64e15;
/** The heaviest load and the most help on an assisted lift, in kilograms as loads are kept; a load typed is kept within them too. */
export const LOAD_MAX = LIMITS.loadLb * LB,
  LOAD_MIN = -LIMITS.assistKg;
/** What a kept unknown field adds to the saved text beside its key and value: two quotes, a colon and a comma. */
const EXTRA_KEY_COST = 4;
/** The characters of a content hash that tell a duplicate's id apart. */
const DUP_HASH = 6;

/** A plan's numbers, routine item or a workout's block alike: each within its
    bound, the default plan's where it is missing or not a number, in the one
    key order both have always been written in. */
function planNums(p: Rec): Pick<Plan, 'sets' | 'repMin' | 'repMax' | 'rir' | 'rest' | 'inc'> {
  const D = DEFAULT_PLAN;
  return {
    sets: clampN(p.sets, 1, LIMITS.sets, D.sets),
    repMin: clampN(p.repMin, 1, LIMITS.repRange, D.repMin),
    repMax: clampN(p.repMax, 1, LIMITS.repRange, D.repMax),
    rir: clampN(p.rir, 0, EFFORT_TOP, D.rir),
    rest: clampN(p.rest, 0, LIMITS.restS, D.rest),
    inc: clampN(p.inc, 0, LIMITS.step, D.inc)
  };
}

/** The load jump of a plan or a lift in percent, within its bound, absent unless set, so older ones keep their hash. */
function jumpOf(p: Rec): { jump?: number } {
  const jump = Number(p.jump);
  return p.jump != null && p.jump !== '' && isNum(jump) ? { jump: Math.min(Math.max(jump, 0), LIMITS.jumpPct) } : {};
}

/* ---------- a lift's lines of sets ---------- */

/** A share of a load within `[lo, hi]`, to a tenth of a percent, or undefined where it is none. */
const shareIn = (v: unknown, [lo, hi]: readonly number[]): number | undefined => {
  const n = numOr(v, NaN);
  return isNum(n) && n >= lo && n <= hi ? r3(n) : undefined;
};

/** The marks of a line, on a plan or on a workout: all-out, the heaviest, lighter by a share, or a percent of the training max. */
function lineMarks(l: Rec): Pick<SetLine, 'out' | 'top' | 'off' | 'pc'> {
  const off = shareIn(l.off, LIMITS.lighter),
    pc = shareIn(l.pc, LIMITS.share);
  return {
    ...(l.out === true ? { out: true as const } : {}),
    ...(l.top === true ? { top: true as const } : {}),
    // A line's load comes from one place.
    ...(pc !== undefined ? { pc } : off !== undefined ? { off } : {})
  };
}
const LINE_MARKS = ['out', 'top', 'off', 'pc'] as const,
  KNOWN_LINE: ReadonlySet<string> = new Set([...LINE_MARKS, 'rest']),
  KNOWN_MARK: ReadonlySet<string> = new Set([...LINE_MARKS, 'i', 'wk', 'all', 'max', 'at', 'held', 'find', 'less']);

/** A list of a plan's lines as kept, those it can read. */
const setLines = (v: unknown): SetLine[] =>
  (arr(v) || []).slice(0, LIMITS.lines).flatMap(l0 => {
    const l = rec(l0);
    if (!l) return [];
    const { sets: n, repMin: lo, repMax: hi, rest } = planNums({ sets: l.n, repMin: l.lo, repMax: l.hi, rest: l.rest });
    return [
      keepExtra(l0, { n, lo, hi: Math.max(lo, hi), ...lineMarks(l), ...(isNum(l.rest) ? { rest } : {}) }, KNOWN_LINE)
    ];
  });

/** A lift's lines and weeks ({ sp }), or nothing where a week of them has no line. */
function setPlanField(v: unknown): { sp?: SetPlan } {
  const p = rec(v),
    weeks = (arr(p?.weeks) || []).slice(0, LIMITS.weeks).map(w0 => {
      const w = rec(w0) || {},
        off = shareIn(w.off, LIMITS.lighter);
      return keepExtra(w0, { lines: setLines(w.lines), ...(off !== undefined ? { off } : {}) }, new Set(['off']));
    }),
    every = setLines(p?.every),
    by = pick(p?.by, ['heavy', 'pyramid', '531'] as const);
  if (!p || !weeks.length || weeks.some(w => !w.lines.length)) return {};
  return {
    sp: keepExtra(v, { weeks, ...(every.length ? { every } : {}), ...(by ? { by } : {}) }, new Set(['every', 'by']))
  };
}

/** Which line of its plan a workout's exercise is ({ ln }), or nothing on a lift of plain sets. */
function lineField(v: unknown): { ln?: LineMark } {
  const l = rec(v);
  if (!l || Array.isArray(v)) return {};
  const whole = (x: unknown, lo: number, hi: number): number | undefined =>
    typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi ? x : undefined;
  const load = (x: unknown): number | undefined => {
    const n = numOr(x, NaN);
    return isNum(n) && n >= LOAD_MIN && n <= LOAD_MAX ? n : undefined;
  };
  const i = whole(l.i, 1, LIMITS.lines * 2),
    wk = arr(l.wk),
    of = whole(wk?.[1], 1, LIMITS.weeks),
    week = of && whole(wk?.[0], 1, of),
    al = arr(l.all),
    sets = whole(al?.[0], 1, LIMITS.sets * LIMITS.lines * 2),
    outs = sets && whole(al?.[1], 0, sets),
    max = load(l.max),
    at = load(l.at),
    less = shareIn(l.less, LIMITS.lighter);
  const ln = keepExtra(
    v,
    {
      ...(i ? { i } : {}),
      ...lineMarks(l),
      ...(week && of ? { wk: pair(week, of) } : {}),
      ...(sets && outs !== undefined ? { all: pair(sets, outs) } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(at !== undefined ? { at } : {}),
      ...(l.held === true ? { held: true as const } : {}),
      ...(l.find === true ? { find: true as const } : {}),
      ...(less !== undefined ? { less } : {})
    },
    KNOWN_MARK
  );
  return Object.keys(ln).length ? { ln } : {};
}

/* ---------- fields a newer build added ---------- */

/* Fields a newer build adds to a record, kept as they came. Every record
   is rebuilt from the fields this build knows, so a phone on an older build
   would drop anything newer whenever it loaded or synced the log (an r37
   phone wiped a lift goal set on r38). A field this build does not know is
   kept, untouched and never read. Only plain JSON data passes, under a name
   that cannot reach Object's prototype, at most EXTRA_KEYS fields and
   EXTRA_MAX characters of them (names included) per record, so a hostile
   backup or cloud row can neither run anything nor grow the log past what a
   sync document holds. `known` names fields this build writes only when valid
   (a load jump, a distance): an invalid one is dropped, not kept as if new.
   With anything kept, the record takes the key order it came in: sync
   documents are compared as written, key order included, so a newer build
   that puts its field mid-record and this one that put it last would rewrite
   each other's copy on every pull, as settings once did. A record with
   nothing unknown comes out as if none of this were here, so its fingerprint
   and the sync are unchanged. */
/** A record with the unknown fields its source carried kept (above); `keepExtra.n` counts the fields kept, for the suites. */
export function keepExtra<O extends object>(src: unknown, out: O, known?: ReadonlySet<string>): O {
  keepExtra.n += extraInto(src, out, known);
  return out;
}
keepExtra.n = 0;
/** The work of keepExtra, counted for its caller: the unknown fields of `src` written into `out` within the limits,
    and how many were kept. The workout in progress and the log itself use it uncounted: the count the suites read is of records' fields. */
function extraInto(src: unknown, out: object, known?: ReadonlySet<string>): number {
  const S = rec(src);
  if (!S || Array.isArray(src)) return 0;
  let room = EXTRA_MAX,
    n = 0;
  for (const k of Object.keys(S)) {
    if (n >= EXTRA_KEYS) break;
    if (k in out || (known && known.has(k)) || !okExtraKey(k)) continue;
    const v = S[k];
    if (v === undefined || typeof v === 'function') continue;
    let j: string | undefined;
    try {
      j = JSON.stringify(v);
    } catch (e) {
      // A value JSON cannot write (a cycle, a BigInt) is not plain data, so it is not kept.
      continue;
    }
    const cost = j === undefined ? 0 : k.length + j.length + EXTRA_KEY_COST;
    if (j === undefined || cost > room) continue;
    room -= cost;
    n++;
    // Written as an assignment writes it, under a name okExtraKey allowed.
    Object.assign(out, { [k]: parseJson(j) });
  }
  if (n) orderLike(S, out);
  return n;
}
/** Puts a rebuilt record's fields in the order its source had them, the rest after in their own order: the record's
    fields read once, then each taken out and written back, those the source has first (a field written again stays
    where it stood, so taking it out first is what moves it). */
function orderLike(S: Rec, out: object): void {
  const was: Rec = { ...rec(out) };
  const ks = Object.keys(S).filter(k => Object.prototype.hasOwnProperty.call(was, k));
  for (const k of [...ks, ...Object.keys(was).filter(k => !ks.includes(k))]) {
    Reflect.deleteProperty(out, k);
    Object.assign(out, { [k]: was[k] });
  }
}

/* ---------- records ---------- */

/** A cardio row of a workout in progress: a saved entry's fields, its minutes blank until typed. */
type CardioRow = Omit<CardioEntry, 'min'> & { min: number | null };

/* One cardio or mobility entry, cleaned, its minutes the one field a saved
   entry and a workout's row read differently: a saved one's are 1 at the
   least (`none` 1), a row's may still be blank (`none` null). Its date is its own; a row of a workout with none takes
   the workout's (`dateIfNone`, the date its session saves it under), never the phone's, so every phone reads it alike.
   A saved entry keeps what came: one with no valid date is left out where the log is read, as a weigh-in is. */
function cardioOf<M extends number | null>(
  c: unknown,
  none: M,
  dateIfNone: string | null,
  i?: number
): Omit<CardioEntry, 'min'> & { min: number | M } {
  const C = rec(c) || {};
  const m = numOr(C.min, NaN),
    hr = numOr(C.hr, NaN),
    dk = numOr(C.dist, NaN);
  return keepExtra(
    c,
    {
      id: typeof C.id === 'string' ? fixId(C.id) : did('c', c, i),
      date:
        typeof C.date === 'string' && isDate(C.date)
          ? C.date
          : (dateIfNone ?? (typeof C.date === 'string' ? C.date : '')),
      kind: typeof C.kind === 'string' && CARDIO_KINDS.has(C.kind) ? C.kind : 'other',
      min: isNum(m) && m > 0 ? Math.min(Math.round(m), LIMITS.minutes) : none,
      hr: isNum(hr) && hr >= LIMITS.hr[0] && hr <= LIMITS.hr[1] ? Math.round(hr) : null,
      when: typeof C.when === 'string' && CARDIO_WHENS.has(C.when) ? C.when : 'solo',
      note: typeof C.note === 'string' ? C.note.slice(0, LIMITS.cardioNote) : '',
      demo: !!C.demo,
      ...(isNum(dk) && dk > 0 ? { dist: Math.min(r3(dk), LIMITS.distKm) } : {})
    },
    KNOWN_CARDIO
  );
}
/** One saved cardio or mobility entry, cleaned. */
export const cleanCardio = (c: unknown, i?: number): CardioEntry => cardioOf(c, 1, null, i);
/** One cardio row of a workout in progress, on the workout's date when it has none of its own, cleaned: its minutes may still be blank. */
export const cleanDraftCardio = (c: unknown, date: string, i?: number): CardioRow => cardioOf(c, null, date, i);

/** A record's pictures as a field to spread last: { pics } when it has any, nothing otherwise. */
const picsField = (v: unknown): { pics?: string[] } => {
  const p = picIds(v);
  return p ? { pics: p } : {};
};

/** The variation a block or plan item is done as (Exercise.of), as a field to spread last: { vr } when it names one other
    than its own lift, nothing otherwise. */
const vrField = (v: unknown, exId: string): { vr?: string } =>
  typeof v === 'string' && v && v !== exId ? { vr: fixId(v) } : {};

/** A pair of numbers, as a rep range is kept. */
const pair = (a: number, b: number): [number, number] => [a, b];

/* A saved session, cleaned: called only on one okSess accepted (a record with
   a date and a list of exercises), which the reader of its exercises relies
   on; so its date is that string (the '' after it is never reached). */
/** A saved session, cleaned field by field. */
export function cleanSess(raw: unknown, si: number): Session {
  const ss = rec(raw) || {};
  const durMin = Number(ss.durMin),
    t = Number(ss.t);
  return keepExtra(
    raw,
    {
      id: typeof ss.id === 'string' ? fixId(ss.id) : did('s', raw, si),
      date: typeof ss.date === 'string' ? ss.date : '',
      dayIdx: clampN(ss.dayIdx, 0, MAX_DAYS - 1, 0),
      dayId: typeof ss.dayId === 'string' ? fixId(ss.dayId) : null,
      durMin: Number.isFinite(durMin) && durMin >= 1 && durMin <= LIMITS.minutes ? Math.round(durMin) : null,
      dayName: typeof ss.dayName === 'string' ? ss.dayName : 'Workout',
      routineId: typeof ss.routineId === 'string' && ss.routineId ? fixId(ss.routineId) : '',
      notes: typeof ss.notes === 'string' ? ss.notes : '',
      demo: !!ss.demo,
      deload: !!ss.deload,
      light:
        ss.light === true || (ss.light == null && typeof ss.dayName === 'string' && / \(lighter\)$/.test(ss.dayName)),
      // Freestyle: not tied to a routine day. Check-in: the three pre-session taps.
      free: ss.free === true ? true : undefined,
      chk: cleanChk(rec(ss.chk)) || undefined,
      ex: (arr(ss.ex) || [])
        .flatMap((b0): SessionEx[] => {
          const b = rec(b0);
          if (!b || typeof b.exId !== 'string' || !arr(b.sets)) return [];
          const rr = arr(b.rr);
          return [
            keepExtra(
              b0,
              {
                exId: fixId(b.exId),
                note: typeof b.note === 'string' ? b.note : '',
                // Planned rep range at the time, [min,max]. Older sessions have none.
                rr:
                  rr && rr.length === 2 && rr.every(v => Number.isFinite(Number(v)) && Number(v) > 0)
                    ? pair(Math.round(Number(rr[0])), Math.round(Number(rr[1])))
                    : null,
                // Marked trimmed (Short on time, under half its sets) by builds up to r53, and no longer written or read (V's one rule reads the log); kept, here and in drafts, so a record saved with it keeps its shape and hash.
                cut: b.cut === true ? true : undefined,
                // One exercise made lighter mid-session (Make it lighter): out of trends and targets, the rest of the session counts.
                light: b.light === true ? true : undefined,
                // Held for a flagged injury, its key: left out of its trend. Absent unless held, so earlier records keep their hash.
                ...(typeof b.inj === 'string' && isMuscleOrJoint(b.inj) ? { inj: b.inj } : {}),
                sets: (arr(b.sets) || []).flatMap((x0): LoggedSet[] => {
                  const x = rec(x0);
                  if (!x) return [];
                  const sg = askedOf(x);
                  return [
                    keepExtra(
                      x0,
                      {
                        // Below 0 only for assisted sets (bodyweight minus the machine's help).
                        w: clampN(x.w, LOAD_MIN, LOAD_MAX, 0),
                        r: Math.round(clampN(x.r, 0, LIMITS.reps, 0)),
                        rir: x.rir == null || x.rir === '' ? null : clampN(x.rir, 0, EFFORT_TOP, null),
                        warm: !!x.warm,
                        drop: !!x.drop && !x.warm,
                        cal: x.warm ? undefined : cleanCal(rec(x.cal)) || undefined,
                        // The row's own id, last, where a build before it kept the unknown field.
                        ...(typeof x.rid === 'string' ? { rid: fixId(x.rid) } : {}),
                        // What the app asked of it, after the id, where a build before 2.61 keeps it.
                        ...(sg ? { sg } : {}),
                        // The unit its load was entered in, last, where a build that stores none keeps it.
                        ...unitField(clampN(x.w, LOAD_MIN, LOAD_MAX, 0), x.u),
                        ...extrasRead(x, Math.round(clampN(x.r, 0, LIMITS.reps, 0)))
                      },
                      KNOWN_SET
                    )
                  ];
                }),
                // The sets its routine's plan gave it when saved, last, as Finish writes it; absent unless recorded, so older records keep their hash.
                ...(typeof b.ps === 'number' && Number.isInteger(b.ps) && b.ps >= 1 && b.ps <= LIMITS.sets
                  ? { ps: b.ps }
                  : {}),
                // Done at a new machine or gym, last, as Finish writes it; absent unless marked, so older records keep their hash.
                ...(b.nw === true ? { nw: true as const } : {}),
                // The machine it was done on, after it, as Finish writes it, and whether the app kept that name; absent unless named, so older records keep their hash.
                ...cleanName(b),
                // The pictures on its note, by id, last; absent unless there are any, so older records keep their hash.
                ...picsField(b.pics),
                // The variation that counts with it, done as, last: absent unless done as one, so older records keep their hash.
                ...vrField(b.vr, fixId(b.exId)),
                // What it was asked to beat, last, where a build before it keeps the unknown field; absent when nothing was.
                ...goalField(rec(b.goal)),
                // Which line of its lift's plan it was, last; absent on a lift of plain sets, so older records keep their hash.
                ...lineField(b.ln),
                // Its warm-ups not logged, kept for its next workout, last; absent with none, so older records keep their hash.
                ...wuField(b.wu)
              },
              KNOWN_SEX
            )
          ];
        })
        .filter(b => b.sets.length),
      // When the session started: orders two sessions on one day. Absent on older ones, so their records hash as before; kept only as a time a Date can hold.
      t: isTime(Math.round(t)) ? Math.round(t) : undefined,
      // The sessions a week its routine planned when saved (pwOf); absent unless recorded, so older records keep their hash.
      // At most seven, as every build before reads it: a week of more is not recorded (pwOf).
      pw: typeof ss.pw === 'number' && Number.isInteger(ss.pw) && ss.pw >= 1 && ss.pw <= WEEK_DAYS ? ss.pw : undefined,
      // The pictures on the workout's notes, by id; absent unless there are any, so older records keep their shape and hash.
      ...picsField(ss.pics),
      // Its day's second workout: 2 or absent, last, where a build before r68 keeps it among its extras.
      ...(ss.part === 2 ? { part: 2 as const } : {})
    },
    KNOWN_SESS
  );
}

/* ---------- the routine a new install starts with ---------- */

/* The routine a new install starts with (V, decision 114): Upper /
   lower, 4 days, the all-round choice, so someone who taps Log a workout now
   or Import instead of picking is not dropped into the six-day high-volume
   split. Saves that already have routines keep theirs. The suites built on
   the routine installs started with before r29 run with IRONLOG_STARTER set
   to it (tests/h.js); nothing else sets it. */
/** A new install's routine: Upper / lower, 4 days (or the template a suite names). */
export function starterRoutine(): NewRoutine {
  const k = window.IRONLOG_STARTER;
  // 'ul4' is a template's key, and a suite's name is checked to be one, so a routine always comes back (the !).
  return routineFromTemplate(k && TEMPLATES.some(t => t.key === k) ? k : 'ul4')!;
}

/* An untouched starter, the current one or the one installs began with
   before r29, is replaced when a ready-made routine is picked on a first run. */
/** The signatures of the two routines a new install has begun with. */
export function starterSigs(): string[] {
  return [routineSig(starterRoutine()), starterSigBefore(), routineSig(defaultRoutine())];
}
/* The starter as installs made it up to r63, before an isolation lift's
   rest became ISO_REST at least: a phone set up then and never
   changed still has it. */
function starterSigBefore(): string {
  const k = window.IRONLOG_STARTER;
  const key = k && TEMPLATES.some(t => t.key === k) ? k : 'ul4';
  // templateSigsBefore lists every template in TEMPLATES' order, so the key's place finds it.
  return templateSigsBefore()[TEMPLATES.findIndex(t => t.key === key)] ?? routineSig(starterRoutine());
}

/* A ready-made routine removed exactly as shipped can be added again from
   New from a template, so it is not kept in Recently deleted (V: the
   same templates sat there for every new user with no way to clear them). */
let tplCache: Set<string> | null = null;
/** The signatures of every ready-made routine, made once. */
function tplSigs(): Set<string> {
  if (!tplCache)
    tplCache = new Set(
      [...TEMPLATES.map(t => routineFromTemplate(t.key)), starterRoutine(), defaultRoutine()]
        .filter(r => !!r)
        .map(r => routineSig(r))
        .concat(templateSigsBefore())
    );
  return tplCache;
}
/** Whether a routine (from the log, or a copy in Recently deleted) is a ready-made one exactly as shipped. */
export function plainTemplate(r: unknown): boolean {
  try {
    // routineSig reads the fields a routine has; a record that lacks them throws into the catch (the cast).
    return !!r && tplSigs().has(routineSig(r as Parameters<typeof routineSig>[0]));
  } catch (e) {
    // Not a routine at all, so not a ready-made one.
    return false;
  }
}

/* A machine, cable or Smith lift's session names its machine (mc) when it is saved and when the lifter picks one; one
   that names none (saved before, imported, or by an older build) is read on the machine of the last session before it
   that began one (machineKeys). The log keeps only what the lifter did. So a change that would move a session it does
   not touch to another machine (deleting, moving or taking the lift out of the session that began one, restoring one,
   a past workout dated before it) names that session where it was, as part of the change (act.ts): a session moves to
   another machine only by a pick. The name is one the app kept (machines.ts), no one's edit: a merge or an Undo reads it
   as absent and never takes it off, so it never beats a lifter's edit made elsewhere and stays as long as the session
   reads there. Read as the index reads (sameExOnce, working sets only), but by the machine each names or follows, not the
   one that was joined with it: joining two writes no session. */
/** Where each machine lift's sessions that name no machine read, in log `st`: by session, lift and kind (light or not), the machine's key and the exercises it names. */
export function machineReadings(st: State): Map<string, { key: string; ss: Session; at: number[] }> {
  const onM = new Set(st.exercises.filter(onMachines).map(e => e.id));
  const out = new Map<string, { key: string; ss: Session; at: number[] }>();
  if (!st.sessions.some(ss => ss.ex.some(b => !b.mc && onM.has(b.exId) && b.sets.some(isWork)))) return out;
  const byEx = new Map<
    string,
    { sid: string; nw?: true; named?: string; mk: string; k: string; ss: Session; at: number[] }[]
  >();
  for (const ss of [...st.sessions].sort(sessCmp))
    for (const m of sameExOnce(ss.ex)) {
      if (!onM.has(m.exId) || !m.sets.some(isWork)) continue;
      const xs = byEx.get(m.exId) || [];
      byEx.set(m.exId, xs);
      xs.push({
        sid: ss.id,
        ...(m.nw ? { nw: true as const } : {}),
        ...(m.mc ? { named: m.mc } : {}),
        mk: '',
        k: `${ss.id}|${m.exId}|${m.light ? 1 : 0}`,
        ss,
        at: ss.ex.flatMap((b, i) => (b.exId === m.exId && !!b.light === !!m.light && !b.mc ? [i] : []))
      });
    }
  for (const xs of byEx.values()) {
    machineKeys(xs);
    for (const x of xs) if (x.at.length) out.set(x.k, { key: x.mk, ss: x.ss, at: x.at });
  }
  return out;
}
/** Names in place, in log `st` after a change, each session that names no machine and now reads on another than it did
    before the change (`before`, machineReadings of the log then) with the machine it was on, and each the change put in
    Recently deleted with the one it was on there, so it comes back to it (above); true when it named one. `beforeWrite`
    runs once, before the first name is written: act.ts notes the lifter's change there, so names written into sessions
    the change did not touch move no edit time (sync.ts editsNoted). */
export function keepMachines(
  st: State,
  before: ReadonlyMap<string, { key: string; ss: Session; at: number[] }>,
  beforeWrite?: () => void
): boolean {
  if (!before.size) return false;
  const named = new Map<Session, Map<number, string>>();
  for (const [k, now] of machineReadings(st)) {
    const was = before.get(k);
    if (!was || was.key === now.key) continue;
    const at = named.get(now.ss) || new Map<number, string>();
    for (const i of now.at) at.set(i, was.key);
    named.set(now.ss, at);
  }
  const here = new Set(st.sessions.map(q => q.id));
  // Each entry of Recently deleted to name, with its exercises named: worked out first, written below with the rest.
  const puts: { t: Trashed; ex: unknown[] }[] = [];
  for (const t of st.trash) {
    if (t.kind !== 'session' || here.has(t.id)) continue;
    const ex = arr(t.data.ex);
    if (!ex) continue;
    const put = ex.map(b => {
      const B = rec(b);
      const was =
        B && typeof B.exId === 'string' && !B.mc ? before.get(`${t.id}|${B.exId}|${B.light ? 1 : 0}`) : undefined;
      return was && B ? { ...B, ...keptName(was.key) } : b;
    });
    if (put.some((b, i) => b !== ex[i])) puts.push({ t, ex: put });
  }
  if (!named.size && !puts.length) return false;
  if (beforeWrite) beforeWrite();
  nameSessions(st, named);
  for (const { t, ex } of puts) t.data = { ...t.data, ex };
  return true;
}
/** Names in place, as names the app kept, the exercises of log `st` given in `named` (a session, then each exercise's place and its machine's key). */
export function nameSessions(st: State, named: ReadonlyMap<Session, ReadonlyMap<number, string>>): void {
  // Each session named read again as any session is, so the name sits where cleanSess writes it.
  st.sessions.forEach((ss, k) => {
    const at = named.get(ss);
    if (at)
      st.sessions[k] = cleanSess(
        {
          ...ss,
          ex: ss.ex.map((b, i) => {
            const key = at.get(i);
            return key === undefined ? b : { ...b, ...keptName(key) };
          })
        },
        k
      );
  });
}

/* ---------- the whole log ---------- */

/** The log of a new device, and of Erase everything, before normalize() fills it in. */
type Fresh = {
  version: number;
  settings: Rec;
  exercises: Exercise[];
  routines: NewRoutine[];
  activeRoutineId: string;
  sessions: unknown[];
  bodyweights: unknown[];
  measurements: unknown[];
  draft: null;
  deloadWeek: null;
  injuries: unknown[];
  cardio: unknown[];
  trash: unknown[];
};
/** A new log: the starter routine, the library and the settings a new install begins with. */
function freshState(): Fresh {
  const r = starterRoutine();
  return {
    version: STATE_VERSION,
    settings: {
      unit: 'lb',
      theme: 'dark',
      bands: parseJson(JSON.stringify(BANDS)),
      priorities: [],
      dashFolded: DSEC_FOLDED.slice(),
      lastExport: null,
      barKg: null,
      bwGoalPct: null,
      removedLib: [],
      timerMode: 'auto',
      timerSound: true,
      timerCompact: false,
      autoDone: true,
      homeFolded: [],
      wakeLock: false,
      timeBudget: null,
      rirMode: 'off',
      hidden: DEFAULT_HIDDEN.slice(),
      onboarded: false,
      calSnooze: null
    },
    exercises: libExercises(),
    routines: [r],
    activeRoutineId: r.id,
    sessions: [],
    bodyweights: [],
    measurements: [],
    draft: null,
    deloadWeek: null,
    injuries: [],
    cardio: [],
    trash: []
  };
}

/** A word from a list, as the list holds it, or undefined when the value is none of them. */
const pick = <W extends string>(v: unknown, list: readonly W[]): W | undefined => list.find(w => w === v);
/** The strings of a list that pass a test, in their order. */
const strings = (l: readonly unknown[], ok: (s: string) => boolean): string[] =>
  l.flatMap(k => (typeof k === 'string' && ok(k) ? [k] : []));
/** The muscle keys of a list, in its order (a key twice is kept twice). */
const muscles = (l: readonly unknown[]): MuscleKey[] =>
  l.flatMap(k => {
    const m = MK.find(x => x === k);
    return m ? [m] : [];
  });

/* The settings, merged over the defaults (a save from before a setting
   existed reads it as the app behaved then, not as a new install starts:
   auto-mark off, RIR on, nothing hidden, the code's own section order; only
   a new device or Erase everything, as the fresh state itself, gets the
   new-install layout, auto-mark on and RIR off (V, 2026-12-03: a lifter new
   to the gym starts without rating effort and turns it on when ready)). Each field is worked out from the
   merged copy and written back into it, the copy's own order kept: a field
   it has stays where it stands, and the four a build added after the others
   (the section order, the folds, the fold flag and the height) go last when
   it lacks them, as every build since r28 has put them, so the synced
   settings keep one key order across builds and no build rewrites another's.
   A setting a newer build saved is kept beside these, unread. Optional
   settings stay absent unless set, so older records keep their fingerprints
   and sync does not see them as edited. */
/** The settings of a save, cleaned (above). */
function cleanSettings(s: Rec, f: Fresh): Settings {
  const fresh = s === f;
  const base = fresh ? f.settings : { ...f.settings, autoDone: false, rirMode: 'on' as const, hidden: [] };
  const st: Rec = { ...base, ...spread(s.settings || {}) };
  // The settings as they came, read beside the merged ones for the two fields whose absence means something (the folds, the removed built-ins).
  const sIn = rec(s.settings) || {};
  const accent = pick(st.accent, ['blue', 'volt', 'ember', 'pink', 'violet', 'cyan', 'red'] as const);
  const style = styleKept(st.style);
  const bwEvery = bwEveryKept(st.bwEvery);
  const blockWeeks = blockWeeksKept(st.blockWeeks);
  const wf = st.weekFrom;
  const weekFrom = weekFromOf(wf);
  const rirScale = pick(st.rirScale, ['half', 'rpe'] as const);
  const userName = typeof st.userName === 'string' ? st.userName.replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : '';
  const secOrder = (() => {
    const so = st.secOrder === undefined && fresh ? defaultOrder() : st.secOrder;
    const clean: Record<string, string[]> = {};
    const O = rec(so);
    if (O)
      for (const t of SEC_TABS) {
        const l = arr(O[t]);
        if (l) clean[t] = strings(l, k => safeKey(k) && k.length < LIMITS.secKey).slice(0, LIMITS.secKey);
      }
    return clean;
  })();
  const gym = gymClean(rec(st.gym));
  const profile = profClean(rec(st.profile));
  // The muscles the lifter gave a target of their own, in muscle order.
  const own = arr(st.ownTargets);
  const ownTargets = own ? MK.filter(m => own.includes(m)) : [];
  const hf = arr(st.homeFolded),
    fl = arr(st.folds),
    h = arr(st.hidden),
    pr = arr(st.priorities),
    df = arr(sIn.dashFolded);
  const hc = numOr(st.heightCm, NaN),
    tb = numOr(st.timeBudget, NaN),
    bk = numOr(st.barKg, NaN),
    bg = numOr(st.bwGoalPct, NaN);
  const barKept = isNum(bk) && bk > 0 ? Math.min(bk, LIMITS.barKg) : null,
    barUnit = unitField(barKept, st.barU).u;
  // Built-in exercises the user deleted. Without this the library list silently puts every one of them back on the next load.
  const removedLib = (arr(sIn.removedLib) || []).filter(x => typeof x === 'string').map(fixId);
  const inBands = spread(sIn.bands || {});
  const band = (m: MuscleKey): [number, number] => {
    const b = arr(inBands[m]);
    const lo = b ? clampN(b[0], 0, LIMITS.weeklySets, BANDS[m][0]) : BANDS[m][0];
    const hi = b ? clampN(b[1], 0, LIMITS.weeklySets, BANDS[m][1]) : BANDS[m][1];
    // A number the app itself wrote there, on a build that stored them, is no number of the lifter's (targets.ts).
    return ownBand(m, lo > hi ? [hi, lo] : [lo, hi], { profile: profile ?? undefined, ownTargets }, st.bandsFit);
  };
  /* Every muscle's band, in muscle order. Built over an empty record of the
     bands' type and filled for every muscle key just after, which is what the
     cast says: MK is MUSCLES' keys, and MUSCLES names every MuscleKey. */
  const bands = {} as Record<MuscleKey, [number, number]>;
  for (const m of MK) bands[m] = band(m);
  // Each optional setting absent unless set (each kept below is one the merged copy has, so it stays where it stands).
  const vals: Settings = {
    unit: st.unit === 'kg' ? 'kg' : 'lb',
    theme: pick(st.theme, ['system', 'dark', 'light'] as const) ?? 'system',
    // Timer and logging preferences. Older saves have none of these, so each falls back to exactly how the app behaved before they existed.
    timerMode: pick(st.timerMode, ['auto', 'manual', 'off'] as const) ?? 'auto',
    timerSound: st.timerSound !== false,
    timerCompact: st.timerCompact === true,
    autoDone: st.autoDone === true,
    // Optional settings stay undefined unless set.
    ...(accent ? { accent } : {}),
    // Standard is no style stored, so logs without one hash as before.
    ...(style ? { style } : {}),
    ...(st.rirAsk === true ? { rirAsk: true } : {}),
    // History lists what the app asked of each set; absent unless on.
    ...(st.askedShow === true ? { askedShow: true } : {}),
    // Sets past HARD_RIR counted as half a set: absent unless on.
    ...(st.rirHalf === true ? { rirHalf: true } : {}),
    // Adjusting the next sets is on unless turned off; only false is stored, so older saves hash as before.
    ...(st.autoAdj === false ? { autoAdj: false } : {}),
    ...(st.fillFrom === 'mine' ? { fillFrom: 'mine' as const } : {}),
    // Push Me to Progress is on unless turned off, stored as the one above.
    ...(st.push === false ? { push: false } : {}),
    // The layout is the lifter's own as it stands (layout.ts): absent until they lay out anything.
    ...(st.lay === 1 ? { lay: 1 as const } : {}),
    // The weigh-in reminder in days (0 off); absent is every BW_EVERY_DEFAULT days.
    ...(bwEvery !== undefined ? { bwEvery } : {}),
    // This block vs last's length; absent is BLOCK_WEEKS_DEFAULT, so saves without it hash as before.
    ...(blockWeeks !== undefined ? { blockWeeks } : {}),
    // Today opens on a blank session; absent is the plan's day.
    ...(st.todayStart === 'free' ? { todayStart: 'free' } : {}),
    // The weekday the lifter's week starts on, 1 Tuesday to 6 Sunday; absent is Monday, as every log before it.
    ...(weekFrom !== undefined ? { weekFrom } : {}),
    // Effort in half points or RPE; absent is whole RIR, so older saves hash as before.
    ...(rirScale ? { rirScale } : {}),
    // Fill In Suggested Loads, a switch now gone: kept, as smallPlates below is, for the older builds that read it.
    ...(st.loadFill === 'fill' ? { loadFill: 'fill' } : {}),
    ...(userName ? { userName } : {}),
    homeFolded: hf ? strings(hf, k => oneOf(k, ['map', 'body', 'week', 'tiles', 'coach', 'injuries'])) : [],
    // Section order per tab (drag the ⠿ in a section header): a new install starts in the default order.
    secOrder,
    folds: fl ? strings(fl, k => safeKey(k) && k.length < LIMITS.foldKey).slice(0, LIMITS.folds) : [],
    wakeLock: st.wakeLock === true,
    // Small change plates: absent unless on, so saves without it hash as before. Nothing sets it now (its
    // toggle went with the plates line); a log that has it keeps it for builds before 2.42, which read it.
    ...(st.smallPlates === true ? { smallPlates: true } : {}),
    // Your gym and the profile: absent unless set, rebuilt in one key order.
    ...(gym ? { gym } : {}),
    ...(profile ? { profile } : {}),
    ...(ownTargets.length ? { ownTargets } : {}),
    // The scale's unit: absent unless set apart from the app's, so saves without it hash as before.
    ...(st.bwUnit === 'kg' || st.bwUnit === 'lb' ? { bwUnit: st.bwUnit } : {}),
    // RIR: on (as logged), cal (on, shifted by your calibration sets), off.
    rirMode: pick(st.rirMode, ['on', 'off', 'cal'] as const) ?? 'on',
    hidden: h ? [...new Set(strings(h, k => HIDDEN_KEPT.has(k)))] : [],
    onboarded: st.onboarded === true,
    calSnooze: typeof st.calSnooze === 'string' && isDate(st.calSnooze) ? st.calSnooze : null,
    // Legacy fold flag from older builds; unused, kept so old saves round-trip.
    tidyV: numOr(st.tidyV, 0) >= 1 ? 1 : 0,
    // Height in cm for waist-to-height; the one body measure that does not change.
    heightCm: isNum(hc) && hc >= LIMITS.heightCm[0] && hc <= LIMITS.heightCm[1] ? r1(hc) : null,
    timeBudget: isNum(tb) && tb >= LIMITS.budgetMin[0] ? Math.min(Math.round(tb), LIMITS.budgetMin[1]) : null,
    priorities: pr ? muscles(pr) : [],
    // Absent (older saves) means the defaults apply once; after that the user's folds win.
    dashFolded: df ? strings(df, k => oneOf(k, DSEC_KEYS)) : DSEC_FOLDED.slice(),
    lastExport: typeof st.lastExport === 'string' && isDate(st.lastExport) ? st.lastExport : null,
    removedLib,
    barKg: barKept,
    // The unit the bar's weight was entered in (unitField), absent with it.
    ...(barUnit ? { barU: barUnit } : {}),
    bwGoalPct: isNum(bg) ? Math.min(Math.max(bg, -LIMITS.bwRatePct), LIMITS.bwRatePct) : null,
    bands
  };
  for (const k of OPTIONAL_SETTINGS) if (!(k in vals)) delete st[k];
  for (const k of READ_ELSEWHERE) delete st[k];
  return Object.assign(st, vals);
}
/** The settings older builds kept that this one reads elsewhere (normalize), kept no longer: the rest weeks, now records of the log's own, and the least numbers the app wrote over the weekly targets (ownBand). */
const READ_ELSEWHERE = ['restWeeks', 'bandsFit'] as const;
/** The settings absent unless set: each is taken out of the merged copy when it is not (cleanSettings), and one set on
    one side alone is kept when two logs are joined (firstjoin.ts). */
export const OPTIONAL_SETTINGS = [
  'accent',
  'style',
  'rirAsk',
  'askedShow',
  'rirHalf',
  'autoAdj',
  'fillFrom',
  'push',
  'lay',
  'bwEvery',
  'blockWeeks',
  'todayStart',
  'weekFrom',
  'rirScale',
  'loadFill',
  'userName',
  'smallPlates',
  'gym',
  'profile',
  'ownTargets',
  'bwUnit',
  'barU'
] as const satisfies readonly (keyof Settings)[];

/* An exercise, cleaned: called only on one whose id and name are strings
   (the reader above), so its name is given as read. */
/** One exercise of the log, cleaned field by field. */
function cleanExercise(e0: unknown, e: Rec, name: string): Exercise {
  const sc = arr(e.secondary);
  const g = rec(e.goal);
  const inc = numOr(e.inc, NaN),
    bwf = numOr(e.bwf, NaN),
    ml = numOr(e.maxLoad, NaN),
    bar = numOr(e.barKg, NaN);
  const gw = g ? numOr(g.w, NaN) : NaN,
    gr = g ? Math.round(numOr(g.r, NaN)) : NaN;
  // The main muscle as read (an unknown one as chest), and the helpers without it, so a second read changes nothing.
  const primary = typeof e.primary === 'string' && isMuscle(e.primary) ? e.primary : 'chest';
  // A step of 0 is a fixed load (routines.ts stepOnPlans).
  const incK = isNum(inc) && inc >= 0 ? Math.min(inc, LIMITS.step) : null,
    maxK = isNum(ml) && ml > 0 ? Math.min(ml, LOAD_MAX) : undefined,
    barK = isNum(bar) && bar > 0 ? Math.min(bar, LIMITS.barKg) : undefined;
  // On an assisted lift a training max may be help, under 0.
  const pm = numOr(e.pmax, NaN),
    pmBy = numOr(e.pmaxBy, NaN),
    maxP = isNum(pm) ? clampN(pm, LOAD_MIN, LOAD_MAX, 0) : undefined,
    upP = isNum(pmBy) && pmBy > 0 ? Math.min(pmBy, LIMITS.step) : undefined;
  const goal =
    g && isNum(gw) && gw >= 0 && gw <= LOAD_MAX && gr >= 1 && gr <= LIMITS.goalReps && !e.timed && !e.assist
      ? { w: gw, r: gr, ...(g && isDate(g.on) ? { on: String(g.on) } : {}) }
      : undefined;
  return keepExtra(e0, {
    id: fixId(e.id),
    name,
    primary,
    secondary: sc ? strings(sc, m => isMuscle(m) && m !== primary) : [],
    equip: typeof e.equip === 'string' ? e.equip : 'other',
    bw: !!e.bw,
    rare: !!e.rare,
    perSide: !!e.perSide,
    note: typeof e.note === 'string' ? e.note : '',
    custom: !!e.custom,
    archived: !!e.archived,
    // Load step for this exercise everywhere it appears; null falls back to the routine item.
    inc: incK,
    plates: pick(e.plates, ['bar', 'side', 'sleeve', 'none'] as const) ?? null,
    // How the load number reads; absent means the exercise's default.
    load: pick(e.load, ['each', 'total', 'side', 'stack'] as const),
    // Timed: the reps column holds seconds. Heaviest available: the top of the
    // stack or rack, past which progression moves to reps. Absent when unset,
    // so records saved before these existed hash exactly as before.
    timed: e.timed === true ? true : undefined,
    // Compound or isolation, when set in the editor; absent reads it from the name.
    kind: e.kind === 'compound' || e.kind === 'iso' ? e.kind : undefined,
    // Assisted: the load number is the machine's help, stored below 0.
    assist: e.assist === true && !!e.bw ? true : undefined,
    bwf: isNum(bwf) && bwf > 0 && bwf <= LIMITS.bwShare ? Math.round(bwf * HUNDREDTHS) / HUNDREDTHS : undefined,
    maxLoad: maxK,
    // This lift's own bar: a trap or EZ bar instead of the bar in Settings. Absent when unset.
    barKg: barK,
    // A lift goal: a load (added load on a bodyweight lift) for a number of reps. Absent when unset.
    goal,
    /* The unit the lift's equipment is marked in, set by a tap on the unit beside its load: kg or lb. Absent when unset,
       so the lift follows the app's unit and a record saved before this existed hashes as before; a build without it
       keeps it among the fields it does not know (keepExtra). */
    unit: e.unit === 'kg' || e.unit === 'lb' ? e.unit : undefined,
    /* The names given to the machines the lift was done on, by each machine's key: absent until one is named, so a
       record saved before names existed hashes as before, and a build without them keeps them (keepExtra). */
    machines: machineNames(e.machines),
    // The units its step, heaviest load, bar and goal were entered in (unitField), last, where an older build keeps them.
    incU: unitField(incK, e.incU).u,
    maxLoadU: unitField(maxK ?? null, e.maxLoadU).u,
    barU: unitField(barK ?? null, e.barU).u,
    goalU: unitField(goal ? goal.w : null, e.goalU).u,
    // The unit each machine's weights are in, as picked while the lift was on it: absent until one is, last.
    machineU: machineUnits(e.machineU),
    // The lifter's pick of the equipment a refiled lift had (LIB_EQUIP_BEFORE), last, where an older build keeps it.
    equipOwn: e.equipOwn === true ? true : undefined,
    // How each machine is set, as typed: absent until one is, last, where an older build keeps it.
    machineSet: machineTexts(e.machineSet, LIMITS.machineSet),
    // Whether each machine is a stack or plates, as picked while the lift was on it: absent until one is, last.
    machineKind: machineKinds(e.machineKind),
    // A variation's lift (Make a Variation): the one it counts with, or the one it was made from; never itself; last.
    of: liftField(e.of, e.id),
    from: liftField(e.from, e.id),
    // Hold the Weight: absent unless set, last.
    hold: e.hold === true ? true : undefined,
    // The machines said to be one: absent until two are, last.
    machineIs: machineJoins(e.machineIs),
    // The training max its percentages are of, the day it was typed, and how far it goes up a round, last: absent until a plan of percentages has one.
    pmax: maxP,
    pmaxU: unitField(maxP ?? null, e.pmaxU).u,
    pmaxOn: typeof e.pmaxOn === 'string' && isDate(e.pmaxOn) ? e.pmaxOn : undefined,
    pmaxBy: upP,
    // The share its load goes up by, last: absent until it is typed.
    ...jumpOf(e),
    // The goals reached and since replaced, last: absent until there is one.
    ...goalsMetOf(e.goalsMet)
  });
}
/** A lift's reached goals as stored: each a load and reps a goal can have, the unit and the day it was set, the newest LIMITS.goalsMet. */
function goalsMetOf(v: unknown): { goalsMet?: GoalMet[] } {
  const out = (arr(v) || []).flatMap((x0): GoalMet[] => {
    const x = rec(x0),
      w = x ? numOr(x.w, NaN) : NaN,
      r = x ? Math.round(numOr(x.r, NaN)) : NaN;
    if (!x || !isNum(w) || w < 0 || w > LOAD_MAX || !(r >= 1 && r <= LIMITS.goalReps)) return [];
    return [{ w, r, ...(x.u === 'kg' || x.u === 'lb' ? { u: x.u } : {}), on: isDate(x.on) ? String(x.on) : '' }];
  });
  return out.length ? { goalsMet: out.slice(-LIMITS.goalsMet) } : {};
}

/* Two logs joined (a first sign-in, a log kept aside: sync.ts) take every exercise of both by id, and a lift both hold
   is one record, `base`'s, with each field set only on the other side taken from there. Every log holds a record for
   every library lift it has not deleted, so nearly every built-in is in both, and the whole record of one side dropped
   the other side's own kg or lb, step, heaviest load, goal and bar. Set means other than what the field holds on a lift
   nobody has changed: the library's record for a built-in; for a lift of the lifter's own, the empty record, except
   the name, main muscle and equipment it is made with (CUSTOM_MADE_WITH), where `base`'s stands. Set on both sides,
   `base`'s stands, as the whole record did. Machine names, units, setups, kinds and joins join machine by machine, `base`'s first.
   Since the library became its own module (library.ts) it has changed only names, notes and one lift's equipment,
   each rewritten where a log holds the old one (cleanExercises: LIB_NAMES_BEFORE, LIB_NOTES_BEFORE, LIB_EQUIP_BEFORE),
   so both logs hold the library's values as this build has them. A library change to any other field needs the same
   rewrite, or a log still holding the old value would read here as one the lifter set. */
/** The fields a lift of the lifter's own is made with (actspick.ts newEx, importflow.ts): never unset. */
const CUSTOM_MADE_WITH: ReadonlySet<string> = new Set(['name', 'primary', 'equip']);
/* A number set on a lift and the unit it was entered in are one setting: joined from the side its number comes from,
   so a step kept from one log never takes the other log's unit. */
/** Each number set on a lift, by field, with the field of the unit it was entered in. */
const UNIT_OF: Readonly<Record<string, string>> = { inc: 'incU', maxLoad: 'maxLoadU', barKg: 'barU', goal: 'goalU' };
const UNIT_FIELDS: ReadonlySet<string> = new Set(Object.values(UNIT_OF));
/** The fields a lift keeps machine by machine, joined machine by machine. */
const MACHINE_FIELDS: ReadonlySet<string> = new Set(['machines', 'machineU', 'machineSet', 'machineKind', 'machineIs']);
/** Two logs' exercises joined field by field (above): every one of both, by id. */
export function joinExercises(base: readonly Exercise[], other: readonly Exercise[]): Exercise[] {
  const lib = new Map(libExercises().map(e => [e.id, e]));
  const theirs = new Map(other.map(e => [e.id, e]));
  const out = base.map(b => {
    const o = theirs.get(b.id);
    if (!o) return b;
    const L = lib.get(b.id);
    const untouched: Rec = {
      ...(L ? cleanExercise(L, rec(L) || {}, L.name) : cleanExercise({}, { id: b.id }, b.name))
    };
    const bR: Rec = { ...b },
      oR: Rec = { ...o };
    const joined: Rec = { ...bR };
    for (const k of Object.keys(oR)) {
      if (k === 'id' || MACHINE_FIELDS.has(k) || UNIT_FIELDS.has(k) || (!L && CUSTOM_MADE_WITH.has(k))) continue;
      if (canon(bR[k]) === canon(untouched[k]) && canon(oR[k]) !== canon(untouched[k])) {
        joined[k] = oR[k];
        const u = UNIT_OF[k];
        if (u) joined[u] = oR[u];
      }
    }
    // A machine's name, its unit, how it is set, whether it is a stack or plates and what it was joined with join machine by machine, `base`'s first.
    for (const f of ['machines', 'machineU', 'machineSet', 'machineKind', 'machineIs'] as const) {
      const theirs = o[f];
      if (!theirs) continue;
      const mine: Rec = { ...(b[f] || {}) };
      joined[f] = { ...mine, ...Object.fromEntries(Object.entries(theirs).filter(([k]) => !(k in mine))) };
    }
    return cleanExercise(joined, joined, typeof joined.name === 'string' ? joined.name : b.name);
  });
  const have = new Set(base.map(e => e.id));
  return [...out, ...other.filter(e => !have.has(e.id))];
}

/** What a machine's key looks like: the first machine's or a session's id (machineKeys). */
const MACHINE_KEY = /^[A-Za-z0-9_-]{1,40}$/;

/* A lift keeps at most LIMITS.machineNames entries a field. Past that, the newest are kept, in the order they came: a
   machine added or a unit or kind picked on it is the lifter's latest, and the oldest machine's entry is the one that goes. */
/** The newest LIMITS.machineNames entries of a lift's machine field as stored, each under a key a machine can have and
    as `read` gives it (undefined drops it); undefined when none is left. */
function machineField<T>(v: unknown, read: (x: unknown) => T | undefined): Record<string, T> | undefined {
  const r = rec(v);
  if (!r || Array.isArray(v)) return undefined;
  const kept: [string, T][] = [];
  for (const [k, x] of Object.entries(r)) {
    const y = MACHINE_KEY.test(k) ? read(x) : undefined;
    if (y !== undefined) kept.push([k, y]);
  }
  const out = kept.slice(-LIMITS.machineNames);
  return out.length ? Object.fromEntries(out) : undefined;
}
/** A lift's machine names as stored: each a name in one line within LIMITS.name (machineField). */
function machineNames(v: unknown): Record<string, string> | undefined {
  return machineTexts(v, LIMITS.name);
}
/** A line of text per machine as stored (a name, or how the machine is set): one line within `max` characters (machineField). */
function machineTexts(v: unknown, max: number): Record<string, string> | undefined {
  return machineField(v, x => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '') || undefined);
}
/** Another lift's id, as a variation names the lift it counts with or was made from; undefined for none or itself. */
function liftField(v: unknown, self: unknown): string | undefined {
  return typeof v === 'string' && v && v !== self ? fixId(v) : undefined;
}
/** A lift's machines' units as stored: kg or lb (machineField). */
function machineUnits(v: unknown): Record<string, Unit> | undefined {
  return machineField<Unit>(v, x => (x === 'kg' || x === 'lb' ? x : undefined));
}
/** Which of a lift's machines are one, as stored: each key with the one it counts as in the end, so one look says it.
    Two phones can each join the same two the other way about: the first of a circle's keys is then the one all count as. */
function machineJoins(v: unknown): Record<string, string> | undefined {
  const to = machineField(v, x => (typeof x === 'string' && MACHINE_KEY.test(x) ? x : undefined));
  if (!to) return undefined;
  const next = new Map(Object.entries(to)),
    out: [string, string][] = [];
  for (const k of next.keys()) {
    const path = [k];
    let end = k;
    for (let n = next.get(k); n !== undefined; n = next.get(end)) {
      const at = path.indexOf(n);
      if (at >= 0) {
        end = path.slice(at).sort()[0];
        break;
      }
      path.push(n);
      end = n;
    }
    if (end !== k) out.push([k, end]);
  }
  return out.length ? Object.fromEntries(out) : undefined;
}
/** A lift's machines' kinds as stored: a stack or plates (machineField). */
function machineKinds(v: unknown): Record<string, MachineKind> | undefined {
  return machineField<MachineKind>(v, x => (x === 'stack' || x === 'plates' ? x : undefined));
}

/* A routine, cleaned: called only on one whose days are a list (the reader
   above), numbered ri among those kept. Anything that is not explicitly
   fixed-weekday becomes a cycle, which is how every pre-v3 routine migrates.
   A "weekly" routine with more than 7 days cannot exist through the UI; if
   one arrives, all its days are kept as a cycle rather than any cut off. */
/** One routine of the log, cleaned field by field. */
function cleanRoutine(r0: unknown, ri: number): Routine {
  const r = rec(r0) || {};
  const rid = typeof r.id === 'string' ? fixId(r.id) : did('r', r0, ri);
  const rdays = arr(r.days) || [];
  const schedule = r.schedule === 'weekly' && rdays.length <= WEEK_DAYS ? 'weekly' : 'cycle';
  const src = rdays.slice(0, MAX_DAYS);
  const count = schedule === 'weekly' ? WEEK_DAYS : Math.max(1, src.length);
  const days: Day[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    const d0 = src[i];
    const d = rec(d0);
    if (!d) {
      days.push(
        schedule === 'weekly'
          ? { id: rid + '-w' + i, name: i === SUNDAY ? 'Rest' : 'Training day', rest: i === SUNDAY, items: [] }
          : { id: rid + '-p' + i, name: 'Training day', rest: false, items: [] }
      );
      continue;
    }
    const dbase = typeof d.id === 'string' ? fixId(d.id) : rid + '-d' + i;
    const items: PlanItem[] = (arr(d.items) || [])
      .filter(it0 => {
        const it = rec(it0);
        return !!it && typeof it.exId === 'string';
      })
      .map((it0, ii) => {
        const it = rec(it0) || {};
        return keepExtra(
          it0,
          {
            uid: typeof it.uid === 'string' ? fixId(it.uid) : dbase + '-i' + ii,
            exId: fixId(it.exId),
            ...planNums(it),
            ss: typeof it.ss === 'string' && it.ss ? fixId(it.ss) : null,
            ...jumpOf(it),
            // In the day's second workout: true or absent, last, so older items keep their hash.
            ...(it.pm === true && schedule === 'weekly' ? { pm: true as const } : {}),
            // Planned as a variation that counts with it, after it; absent unless planned as one.
            ...vrField(it.vr, fixId(it.exId)),
            // An all-out last set, or lines of sets and weeks of its own, last: absent on a lift of plain sets, so its hash is as before.
            ...(it.out === true ? { out: true as const } : {}),
            ...setPlanField(it.sp)
          },
          KNOWN_ITEM
        );
      })
      .map(it => (it.repMax < it.repMin ? { ...it, repMax: it.repMin } : it));
    fixSupersets(items);
    let id = dbase;
    if (seen.has(id)) id = id + '-' + i;
    seen.add(id);
    // The second workout's name, last and absent unless given, so older days keep their hash.
    const pmName = typeof d.pmName === 'string' ? d.pmName.trim().slice(0, LIMITS.name) : '';
    days.push(
      keepExtra(
        d0,
        {
          id,
          name: typeof d.name === 'string' ? d.name : schedule === 'weekly' ? DAYS[i] : `Day ${i + 1}`,
          rest: !!d.rest,
          items,
          ...(pmName && schedule === 'weekly' ? { pmName } : {})
        },
        KNOWN_DAY
      )
    );
  }
  return keepExtra(r0, { id: rid, name: typeof r.name === 'string' ? r.name : 'Routine', schedule, days });
}

/* What the app asked of a set (391): a load within the loads a set may have and whole reps within the reps it may
   have, each null when none was asked; nothing when neither was, when the value is anything else, or on a warm-up, a
   drop set or a RIR check, which are asked nothing. */
/** A set's asked load and reps as kept, or null. */
function askedOf(x: Rec): Asked | null {
  if (!isMain(x) || x.cal) return null;
  const a = arr(x.sg);
  if (!a || a.length !== 2) return null;
  const [w0, r0] = a;
  const w = w0 == null ? null : isNum(w0) ? clampN(w0, LOAD_MIN, LOAD_MAX, 0) : undefined;
  const r = r0 == null ? null : isNum(r0) ? Math.round(clampN(r0, 0, LIMITS.reps, 0)) : undefined;
  return w === undefined || r === undefined || (w == null && r == null) ? null : [w, r];
}
/** What a lift was asked to beat that day, as saved ({ goal }), or nothing when it is not one a workout can ask. */
function goalField(g: Rec | null): { goal?: Goal } {
  if (!g || (g.kind !== 'load' && g.kind !== 'reps') || ![g.w, g.r, g.n].every(isNum)) return {};
  const w = clampN(g.w, LOAD_MIN, LOAD_MAX, 0),
    r = Math.round(clampN(g.r, 0, LIMITS.reps * LIMITS.sets, 0)),
    n = Math.round(clampN(g.n, 0, LIMITS.sets, 0));
  const to = isNum(g.to) ? { to: clampN(g.to, LOAD_MIN, LOAD_MAX, 0) } : {};
  return r > 0 && n > 0 ? { goal: { kind: g.kind, w, r, n, ...to } } : {};
}
/** A set's partials and its two sides' reps as read (setkinds.ts extrasOf), nothing where it has none. */
function extrasRead(x: Rec, r: number | null): ReturnType<typeof extrasOf> {
  const n = (v: unknown): number => Math.round(clampN(v, 0, LIMITS.reps, 0)),
    [a, b] = arr(x.lr) ?? [];
  return extrasOf({ r, pt: n(x.pt), ...(isNum(a) && isNum(b) ? { lr: [n(a), n(b)] } : {}) });
}

/* The unit a load was entered in, kept beside it. A load of 0 (or none) has none. A number typed or made in a unit lies
   on that unit's 0.05 steps and on no other's (unitOnGrid), so its number gives its unit, and the log is saved and sent
   with each such unit left out (merge.ts storedJson): read here, it takes that unit again. A set saved before units
   were stored, or by a build that stores none, is read the same way, and has none when its number lies on neither
   unit's steps, as every build read it. A unit its number does not give is saved, and kept unless the number lies on
   the other unit's steps and not on its own: a build that stores no unit changed the load and kept the old one. */
/** The unit field of a set or setting whose number is `kg` (kilograms) and whose stored unit is `u`: { u } or nothing. */
function unitField(kg: number | null, u: unknown): { u?: Unit } {
  if (kg == null || !(Math.abs(kg) > 0)) return {};
  const on = unitOnGrid(kg);
  const kept = u === 'kg' || u === 'lb' ? u : null;
  const v = kept && (on == null || on === kept) ? kept : on;
  return v ? { u: v } : {};
}

/** Warm-ups kept for a lift's next workout, as saved (`wu`) or as the workout in progress holds them (`wk`); nothing with none. */
function warmsRead(v: unknown): WarmUp[] | null {
  const of = (arr(v) || []).slice(0, LIMITS.sets).flatMap((x0): WarmUp[] => {
    const x = rec(x0);
    if (!x || !isNum(x.w)) return [];
    const w = clampN(x.w, LOAD_MIN, LOAD_MAX, 0),
      r = Math.round(clampN(x.r, 0, LIMITS.reps, 0));
    return [{ w, ...(r > 0 ? { r } : {}), ...unitField(w, x.u) }];
  });
  return of.length ? of : null;
}
function wuField(v: unknown): { wu?: WarmUp[] } {
  const wu = warmsRead(v);
  return wu ? { wu } : {};
}
function wkField(v: unknown): { wk?: WarmUp[] } {
  const wk = warmsRead(v);
  return wk ? { wk } : {};
}
/** A set row of the workout in progress as normalize reads it, or none when it is not one. */
function cleanDraftSet(x0: unknown): DraftSet[] {
  const x = rec(x0);
  if (!x) return [];
  const sg = askedOf(x);
  return [
    keepExtra(
      x0,
      {
        w: x.w == null ? null : clampN(x.w, LOAD_MIN, LOAD_MAX, 0),
        r: x.r == null || x.r === '' ? null : Math.round(clampN(x.r, 0, LIMITS.reps, 0)),
        rir: x.rir == null || x.rir === '' ? null : clampN(x.rir, 0, EFFORT_TOP, null),
        warm: !!x.warm,
        drop: !!x.drop && !x.warm,
        done: !!x.done,
        cal: x.warm ? undefined : cleanCal(rec(x.cal)) || undefined,
        // The row's own id, last, where a build before it kept the unknown field.
        ...(typeof x.rid === 'string' ? { rid: fixId(x.rid) } : {}),
        // What the app asked of it once ticked (391), after the id.
        ...(sg ? { sg } : {}),
        // The load Keep put the sets under it at.
        ...(isNum(x.nx) ? { nx: clampN(x.nx, LOAD_MIN, LOAD_MAX, 0) } : {}),
        // The load the app put in it, null for one the lifter typed or emptied.
        ...(x.ap === null ? { ap: null } : isNum(x.ap) ? { ap: clampN(x.ap, LOAD_MIN, LOAD_MAX, 0) } : {}),
        // The unit its load was entered in, last.
        ...unitField(x.w == null ? null : clampN(x.w, LOAD_MIN, LOAD_MAX, 0), x.u),
        ...extrasRead(x, x.r == null || x.r === '' ? null : Math.round(clampN(x.r, 0, LIMITS.reps, 0))),
        // The reps of a warm-up brought back from last time, last.
        ...(x.warm && Number(x.wr) > 0 ? { wr: Math.round(clampN(x.wr, 1, LIMITS.reps, 1)) } : {})
      },
      KNOWN_SET
    )
  ];
}
/** A list of reps, a row each, null where a row has none; undefined when it is no list. */
const repsOf = (v: unknown): (number | null)[] | undefined =>
  arr(v)
    ?.slice(0, LIMITS.sets)
    .map(x => {
      const n = numOr(x, NaN);
      return isNum(n) && n >= 0 ? Math.min(n, LIMITS.reps) : null;
    });

/** A list of loads, each with the unit it was entered in; undefined when it is no list of them. */
const loadsOf = (v: unknown): LoadIn[] | undefined => {
  const a = arr(v)
    ?.slice(0, LIMITS.sets)
    .flatMap((x): LoadIn[] => {
      const [w, u] = arr(x) ?? [];
      return isNum(w) ? [[clampN(w, LOAD_MIN, LOAD_MAX, 0), u === 'kg' || u === 'lb' ? u : null]] : [];
    });
  return a?.length ? a : undefined;
};

/** A block of the workout in progress as normalize reads it, or none when it is not one. */
function cleanDraftBlock(b0: unknown): DraftBlock[] {
  const b = rec(b0);
  if (!b || typeof b.exId !== 'string' || !arr(b.sets)) return [];
  const pl = rec(b.plan) || {};
  const plan: DraftBlock['plan'] = {
    ...planNums(pl),
    ss: typeof pl.ss === 'string' && pl.ss ? fixId(pl.ss) : null,
    ...jumpOf(pl),
    // The routine's day it was planned on; absent in older drafts and off a routine.
    ...(typeof pl.day === 'string' && pl.day ? { day: fixId(pl.day) } : {})
  };
  if (plan.repMax < plan.repMin) plan.repMax = plan.repMin;
  const adj = rec(b.adj);
  const adjW = adj ? Number(adj.w) : NaN,
    adjFrom = adj ? Number(adj.from) : NaN,
    sw = Number(b.sw),
    lastW = Number(b.lastW);
  const prev = arr(b.prev),
    need = arr(b.need) ?? [],
    keepRR = arr(b.keepRR),
    ln = rec(b.lastNote);
  return [
    keepExtra(
      b0,
      {
        ...(typeof b.bid === 'string' && b.bid ? { bid: fixId(b.bid) } : {}),
        exId: fixId(b.exId),
        plan,
        note: typeof b.note === 'string' ? b.note : '',
        inj: typeof b.inj === 'string' && isMuscleOrJoint(b.inj) ? b.inj : null,
        hint: typeof b.hint === 'string' ? b.hint : '',
        ...(typeof b.hintAgain === 'string' && b.hintAgain ? { hintAgain: b.hintAgain } : {}),
        // Why its target is what it is, where the card says it openly.
        ...(typeof b.reason === 'string' && b.reason ? { reason: b.reason } : {}),
        last: typeof b.last === 'string' ? b.last : '',
        // Last time's sets as shown in the Last column: short strings, absent in older drafts.
        prev: prev
          ? strings(prev, () => true)
              .slice(0, LIMITS.sets)
              .map(x => x.slice(0, LIMITS.lastText))
          : undefined,
        // Their reps and their day; absent in older drafts.
        prevR: repsOf(b.prevR)?.filter(r => r != null),
        prevL: loadsOf(b.prevL),
        prevOn: typeof b.prevOn === 'string' && isDate(b.prevOn) ? b.prevOn : undefined,
        prevOff: b.prevOff === true ? true : undefined,
        target: typeof b.target === 'string' ? b.target : '',
        // The target in the fewest words: its number and what it is of, or what stands over it.
        ...(typeof need[0] === 'string' && typeof need[1] === 'string' ? { need: [need[0], need[1]] } : {}),
        ...(typeof b.head === 'string' && b.head ? { head: b.head } : {}),
        easier: typeof b.easier === 'string' ? b.easier : null,
        tgt: cleanTgt(rec(b.tgt)),
        // Last time's reps per set: shown as placeholders, so numbers only.
        lastR: repsOf(b.lastR) ?? [],
        // The load they are for; absent in older drafts.
        lastW: b.lastW == null || !isNum(lastW) ? undefined : clampN(b.lastW, LOAD_MIN, LOAD_MAX, 0),
        swappedFrom: typeof b.swappedFrom === 'string' ? fixId(b.swappedFrom) : null,
        cut: b.cut === true ? true : undefined,
        // Added on a lighter day or in a deload, the sets before they were halved, for Finish's offer to the routine; absent otherwise.
        full:
          typeof b.full === 'number' && Number.isInteger(b.full) && b.full >= 1 && b.full <= LIMITS.sets
            ? b.full
            : undefined,
        light: b.light === true ? true : undefined,
        // The date the target came from, when "Last" is a newer session short of its usual, lighter, or a deload.
        basis: typeof b.basis === 'string' && isDate(b.basis) ? b.basis : undefined,
        // The suggested load the rows started from; absent in older drafts.
        sw: b.sw === null ? null : b.sw === undefined || !isNum(sw) ? undefined : clampN(b.sw, LOAD_MIN, LOAD_MAX, 0),
        // The next sets adjusted from a set, and Keep for the rest of the session.
        adj:
          adj && typeof adj.at === 'number' && Number.isInteger(adj.at) && adj.at >= 0 && isNum(adjW) && isNum(adjFrom)
            ? {
                at: adj.at,
                w: clampN(adj.w, 0, LOAD_MAX, 0),
                from: clampN(adj.from, 0, LOAD_MAX, 0),
                r: Math.round(clampN(adj.r, 1, LIMITS.reps, 1)),
                up: adj.up === true,
                why: typeof adj.why === 'string' ? adj.why.slice(0, LIMITS.why) : '',
                // The row it came from, last, where a build before it kept no such field.
                ...(typeof adj.rid === 'string' ? { rid: fixId(adj.rid) } : {})
              }
            : undefined,
        adjOff: b.adjOff === true ? true : undefined,
        ...(b.same === true ? { same: true as const } : {}),
        // Editing a saved session keeps the rep range it was logged under.
        keepRR:
          b.keepRR === undefined
            ? undefined
            : keepRR && keepRR.length === 2
              ? pair(Math.round(Number(keepRR[0])) || 1, Math.round(Number(keepRR[1])) || 1)
              : null,
        lastNote:
          ln && typeof ln.text === 'string' && typeof ln.date === 'string' && isDate(ln.date)
            ? { date: ln.date, text: ln.text }
            : null,
        sets: (arr(b.sets) || []).flatMap(cleanDraftSet),
        // Done at a new machine or gym, last, where the menu adds it; absent unless marked.
        ...(b.nw === true ? { nw: true as const } : {}),
        // The machine it is on, after it: one picked, or in an edit the session's as saved, kept or given (cleanName).
        ...cleanName(b),
        // The pictures on its note, by id, last; absent unless there are any.
        ...picsField(b.pics),
        // The variation that counts with it, done as, last; absent unless done as one.
        ...vrField(b.vr, fixId(b.exId)),
        // Which line of its lift's plan it is, last; absent on a lift of plain sets.
        ...lineField(b.ln),
        // Its warm-ups that wait for next time, last; absent with none.
        ...wkField(b.wk)
      } satisfies DraftBlock,
      KNOWN_BLOCK
    )
  ];
}

/** A Limited equipment session's equipment: the library's kinds it names, in the library's order, or absent. */
function equipList(v: unknown): string[] | undefined {
  const a = arr(v);
  if (!a) return undefined;
  const out = EQUIP.map(([k]) => k).filter(k => a.includes(k));
  return out.length ? out : undefined;
}
/** The draft fields this build writes only when valid (its pictures, its equipment): an invalid one is dropped, not kept as unknown. */
const DRAFT_KNOWN: ReadonlySet<string> = new Set(['pics', 'equip', 'begunAt', 'follows']);

/* The workout in progress, cleaned: called only on one whose exercises are a
   list and whose date is a date (normalize), rebuilt field by field. The logger reads plan, lastR and
   every set field directly, and a check that only confirmed that ex was a
   list let an imported backup carrying a half-written draft throw on first
   paint with no way back. What it is given is read, never written: a save reads the workout on screen this way, and
   one cleaned in place gave that workout other exercises and sets, so a question still open answered to the old
   ones. The fields keep the order the draft had them in, and one it lacks goes after them, as every build since r56 has
   written it. */
/** A workout in progress, cleaned field by field (above). */
function cleanDraft(d: Rec, date: string): DraftLike {
  const startedAt = Number(d.startedAt),
    begunAt = Number(d.begunAt),
    durMin = Number(d.durMin);
  // The workout's pictures: kept when valid, else the field goes, so a draft without any keeps its shape.
  const pics = picIds(d.pics);
  const equip = equipList(d.equip);
  /* The fields this build knows. A field it does not know is kept only within a
     record's limits (kept at any size, a damaged backup's could fill the draft past what a sync document holds). An invalid pictures field goes, not kept as unknown. */
  const out = {
    date,
    id: typeof d.id === 'string' ? fixId(d.id) : did('x', { date: d.date, dayName: d.dayName }, 0),
    dayIdx: clampN(d.dayIdx, 0, MAX_DAYS - 1, 0),
    dayId: typeof d.dayId === 'string' ? fixId(d.dayId) : null,
    startedAt: isTime(startedAt) ? startedAt : null,
    // When the lifting began, once it has; absent before, so a workout's record is unchanged until then.
    ...(isTime(begunAt) ? { begunAt } : {}),
    // The workout closed on this phone just before this one was started here; absent otherwise.
    ...(typeof d.follows === 'string' && d.follows ? { follows: fixId(d.follows) } : {}),
    durMin: Number.isFinite(durMin) && durMin >= 1 ? Math.round(durMin) : null,
    dayName: typeof d.dayName === 'string' ? d.dayName : 'Workout',
    routineId: typeof d.routineId === 'string' && d.routineId ? fixId(d.routineId) : '',
    notes: typeof d.notes === 'string' ? d.notes : '',
    editingId: typeof d.editingId === 'string' ? fixId(d.editingId) : null,
    deload: !!d.deload,
    light: !!d.light,
    limited: d.limited === true ? true : undefined,
    // The equipment a Limited equipment session keeps to, as the library names it; absent when there is none.
    ...(equip ? { equip } : {}),
    ...(pics ? { pics } : {}),
    free: d.free === true ? true : undefined,
    // Started as its day's second workout.
    part: d.part === 2 ? (2 as const) : undefined,
    // Finish's two questions once answered (sets left, ramp-ups), kept as they came: builds up to 2.27 passed them
    // through with every field of the draft and write them still, so every build keeps them alike (tests/storage-sync.js, S-12).
    _rampAsked: typeof d._rampAsked === 'boolean' ? d._rampAsked : undefined,
    // A past workout typed in after the fact: no rest timer, no clock, no check-in.
    past: d.past === true ? true : undefined,
    // The notes the app wrote when the session started, so Discard can tell them from yours.
    note0: typeof d.note0 === 'string' ? d.note0.slice(0, LIMITS.startNote) : undefined,
    chk: cleanChk(rec(d.chk)) || undefined,
    cardio: (arr(d.cardio) || [])
      .filter(c => !!c && typeof c === 'object')
      .map((c, ci) => cleanDraftCardio(c, date, ci)),
    ex: (arr(d.ex) || []).flatMap(cleanDraftBlock)
  };
  extraInto(d, out, DRAFT_KNOWN);
  // Each field in the place the draft had it, those it lacked after.
  const places: Rec = {};
  for (const k of Object.keys(d)) if (k in out) places[k] = undefined;
  return Object.assign(places, out);
}

/** The lifter's exercises and the library's beside them, cleaned, renamed and migrated as normalize reads a save. */
function cleanExercises(listed: unknown[], s: Rec, removedLib: readonly string[]): Exercise[] {
  const exercises: Exercise[] = listed.flatMap(e0 => {
    const e = rec(e0);
    return e && typeof e.id === 'string' && typeof e.name === 'string' ? [cleanExercise(e0, e, e.name)] : [];
  });
  const have = new Set(exercises.map(e => e.id));
  const gone = new Set(removedLib);
  const lib = libExercises();
  /* Through the same cleaning as every other record: appended as the library gives
     them, without inc and plates, the next load added both as null, so normalize twice differed from once and the
     record's sync hash changed on every phone when the library gained a lift. */
  for (const e of lib) {
    const r = rec(e);
    if (r && !have.has(e.id) && !gone.has(e.id)) exercises.push(cleanExercise(e, r, e.name));
  }
  /* A built-in the library has renamed reads by its name now where the log holds one the library gave it before; a name the
     lifter gave it stays. A name in the title style is saved as the one before (merge.ts savedAs), so this rewrites no log. */
  const libName = new Map(lib.map(e => [e.id, e.name]));
  // The same for a note the library has reworded: the old text word for word reads as the library's now; an edited note stays.
  const libNote = new Map(lib.map(e => [e.id, e.note]));
  const libEquip = new Map(lib.map(e => [e.id, e.equip]));
  for (const e of exercises) {
    const now = libName.get(e.id);
    if (now && !e.custom && (LIB_NAMES_BEFORE[e.id] || []).includes(e.name)) e.name = now;
    const note = libNote.get(e.id);
    if (note !== undefined && !e.custom && (LIB_NOTES_BEFORE[e.id] || []).includes(e.note)) e.note = note;
    /* A lift the library has refiled (LIB_EQUIP_BEFORE) reads on its equipment now where the log holds the old one,
       unless the lifter picked the old one since (equipOwn). Saved, sent and compared, it is the old one again
       (merge.ts savedAs), so no log is rewritten by the refile and every build's copy is one record. */
    const equip = libEquip.get(e.id);
    if (equip !== undefined && !e.custom && !e.equipOwn && (LIB_EQUIP_BEFORE[e.id] || []).includes(e.equip))
      e.equip = equip;
  }
  // v1 saves predate the per-side flag, so the built-ins in them all carry
  // perSide:false. Backfill it from the library by id, and only that one
  // field, so any other edit the user made to a built-in survives.
  if (numOr(s.version, 1) < V_PER_SIDE) {
    const libMap = new Map(lib.map(e => [e.id, e]));
    for (const e of exercises) {
      const L = !e.custom && libMap.get(e.id);
      if (L) e.perSide = L.perSide;
    }
  }
  /* v5: add serratus and rotator cuff where the library now lists them as
     secondary. Only those two keys are added, so any other edit survives. A
     built-in whose primary is one of them and reads Chest here was reset by
     an older build that did not know the muscle (its fallback is Chest), so
     it goes back to the library's primary. */
  if (numOr(s.version, 1) < V_NEW_MUSCLES) {
    const libMap = new Map(lib.map(e => [e.id, e]));
    for (const e of exercises) {
      const L = !e.custom && libMap.get(e.id);
      if (!L) continue;
      let sec = e.secondary;
      if (NEW_V5.has(L.primary) && e.primary === 'chest') {
        e.primary = L.primary;
        sec = sec.filter(m => m !== L.primary);
        e.secondary = sec;
        for (const m of L.secondary) if (!sec.includes(m)) sec.push(m);
      }
      for (const m of NEW_MUSCLES_V5) if (L.secondary.includes(m) && e.primary !== m && !sec.includes(m)) sec.push(m);
    }
  }
  return exercises;
}

/* Entries past Recently deleted's days are hidden by this phone's date where they are shown and dropped when
   something is deleted or the app starts (act.ts trashShown and toTrash, actsapp.ts trashTidy), not here: normalize reads every log the same way on every
   phone (it runs in the sync's comparison too), and by the phone's own date one in Los Angeles kept a deletion that
   one in Tokyo, a day ahead at that instant, dropped. */
/** Recently deleted's one order: newest day first, then newest deleted first (an entry with no moment kept after
    those with one), then by id and kind. Every writer of the list keeps it (trashKept), and every phone holds the same
    moment of a deletion (the account's mark of it), so every phone and tab holds one list in one order and its limits
    drop the same entries, the oldest. */
const trashOrder = (a: Trashed, b: Trashed): number =>
  a.date < b.date
    ? 1
    : a.date > b.date
      ? -1
      : (a.at || 0) !== (b.at || 0)
        ? (b.at || 0) - (a.at || 0)
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : a.kind < b.kind
              ? -1
              : a.kind > b.kind
                ? 1
                : 0;
/** Recently deleted in its one order, held to its limits (the newest TRASH_MAX, within TRASH_BYTES): what reading
    the log, a deletion and a copy put aside each leave. */
export function trashKept(list: readonly Trashed[]): Trashed[] {
  const trash = [...list].sort(trashOrder).slice(0, TRASH_MAX);
  while (trash.length > 1 && JSON.stringify(trash).length > TRASH_BYTES) trash.pop();
  return trash;
}
/** Recently deleted as a save holds it: each entry checked, the oldest past the limits dropped. */
function cleanTrash(listed: unknown[]): Trashed[] {
  return trashKept(
    listed.flatMap(t0 => {
      const t = rec(t0);
      const data = t ? rec(t.data) : null;
      const kind = t ? trashKind(t.kind) : null;
      const at = typeof t?.at === 'number' && Number.isFinite(t.at) && t.at > 0 ? t.at : 0;
      return t && typeof t.id === 'string' && kind && typeof t.date === 'string' && isDate(t.date) && data
        ? [
            {
              id: fixId(t.id),
              kind,
              date: t.date,
              data,
              ...(t.clash === true ? { clash: true as const } : {}),
              ...(at ? { at } : {})
            }
          ]
        : [];
    })
  );
}

/** Whether `cur`, a session or cardio entry as normalize cleans it, is the copy entry `t` of Recently deleted holds:
    compared in their cleaned form (reviveEdited, below); a deleted copy that cannot be cleaned reads as the same. */
function asDeleted(cur: { id: string }, t: Trashed): boolean {
  const data = { ...t.data, id: cur.id };
  try {
    if (t.kind === 'session') return !okSess(rec(data)) || sameRecord(cleanSess(data, 0), cur);
    return sameRecord(cleanCardio(data, 0), cur);
  } catch (e) {
    // A copy that cannot be cleaned is read as the same record, so the deletion stands.
    return true;
  }
}
/** Whether `x`, a session or cardio entry as a document holds it, is the copy entry `t` of Recently deleted holds, as reading the log compares them (asDeleted). */
export function deletedCopy(x: unknown, t: Trashed): boolean {
  const R = rec(x);
  if (!R || typeof R.id !== 'string') return false;
  try {
    return asDeleted(t.kind === 'session' ? cleanSess(R, 0) : cleanCardio(R, 0), t);
  } catch (e) {
    // A copy that cannot be cleaned is no copy of the deleted one: nothing is decided by it.
    return false;
  }
}
/** The sessions and cardio a save holds, less the deleted ones, and Recently deleted less the ones edited since (below). */
function reviveEdited(
  sessions: Session[],
  listedCardio: unknown[],
  trash: Trashed[]
): { sessions: Session[]; cardio: CardioEntry[]; trash: Trashed[] } {
  /* A trashed id is a tombstone, but only for the copy that was deleted. If
     the same session was edited afterwards (on another device, or in an edit
     that was open while it was deleted), the edit is newer than the delete:
     keep it and retire the tombstone, because keeping data is the mistake
     that can be undone. Sessions are compared in their cleaned form, so
     field order, defaults added by newer builds and the machine names the app
     kept (machines.ts) do not count as edits. */
  const tS = new Map<string, Trashed>(),
    tC = new Map<string, Trashed>();
  for (const t of trash) {
    if (t.kind === 'session') tS.set(t.id, t);
    else if (t.kind === 'cardio') tC.set(t.id, t);
  }
  const revived = new Set<string>();
  const kept = sessions.filter(ss => {
    const t = tS.get(ss.id);
    if (!t) return true;
    if (asDeleted(ss, t)) return false;
    revived.add(t.id);
    return true;
  });
  const cardio = listedCardio
    .filter(c0 => {
      const c = rec(c0);
      return !!c && isDate(c.date) && isNum(numOr(c.min, NaN)) && numOr(c.min, 0) > 0;
    })
    .map((c, ci) => cleanCardio(c, ci))
    .filter(c => {
      const t = tC.get(c.id);
      if (!t) return true;
      if (asDeleted(c, t)) return false;
      revived.add(t.id);
      return true;
    });
  return {
    sessions: kept,
    cardio,
    trash: revived.size ? trash.filter(t => t.kind === 'routine' || !revived.has(t.id)) : trash
  };
}

/* One id, two different copies: a session moved to a date in another
   half-month on one device while it was edited on another. Both kept, they
   would be counted twice. Keep the copy with more logged sets (then the
   later date) and put the other in Recently deleted under its own id, so
   nothing is lost. Two copies that differ only in the machine names the app
   kept are one (oneSession). Every device resolves it the same way. */
function dedupe<T extends { id: string; date: string }>(
  list0: T[],
  kind: 'session' | 'cardio',
  size: (x: T) => number,
  trash: Trashed[],
  one: (a: T, b: T) => T = a => a
): T[] {
  const byId = new Map<string, T>(),
    extra: T[] = [];
  for (const x of list0) {
    const o = byId.get(x.id);
    if (!o) {
      byId.set(x.id, x);
      continue;
    }
    if (sameRecord(o, x)) {
      byId.set(x.id, one(o, x));
      continue;
    }
    const keepNew =
      size(x) > size(o) || (size(x) === size(o) && (x.date > o.date || (x.date === o.date && canon(x) > canon(o))));
    byId.set(x.id, keepNew ? x : o);
    extra.push(keepNew ? o : x);
  }
  if (!extra.length) return list0;
  for (const x of extra) putAside(trash, x, kind);
  return [...byId.values()];
}
/* A copy put aside is dated by its own date, not the phone's: every phone puts the same entry in Recently deleted, so
   one log reads the same on each and the two copies never clash (by its own date, a phone in Los Angeles and one in
   Tokyo would date it a day apart). Marked as a copy put aside (`clash`), which Recently deleted keeps until the lifter
   restores or deletes it: by its own date alone, a session from weeks back would be hidden at once and dropped by the
   next deletion, its edit with it. Put where Recently deleted's one order puts it, and the list held to its limits
   (trashKept), so reading the log again gives the same list. */
/** The id of copy `x` of a record put aside (above): the record's own, marked with the copy's fingerprint. */
const asideId = (x: { id: string }): string => fixId(x.id + '-dup' + hashStr(canon(x)).slice(0, DUP_HASH));
/** Whether entry `t` of Recently deleted is a copy of record `id` put aside (above). */
export const asideOf = (t: Trashed, id: string): boolean => t.clash === true && t.id === asideId({ ...t.data, id });
/** Puts copy `x` of a session or cardio entry in Recently deleted as a copy put aside, beside the one the log keeps (above). */
export function putAside(trash: Trashed[], x: { id: string; date: string }, kind: 'session' | 'cardio'): void {
  const id = asideId(x);
  if (trash.some(t => t.id === id)) return;
  const kept = trashKept([...trash, { id, kind, date: x.date, data: { ...rec(x), id }, clash: true }]);
  trash.splice(0, trash.length, ...kept);
}

/** The weigh-ins a save holds, each checked. */
function cleanBodyweights(listed: unknown[]): Bodyweight[] {
  // Numbered among those kept, as one with no id is named by its place (did); each has a date (the filter), the '' never reached.
  return listed
    .filter(b0 => {
      const b = rec(b0);
      return !!b && isDate(b.date) && isNum(numOr(b.kg, NaN)) && numOr(b.kg, 0) > 0;
    })
    .map((b0, bi) => {
      const b = rec(b0) || {};
      return keepExtra(b0, {
        id: typeof b.id === 'string' ? fixId(b.id) : did('b', b0, bi),
        date: typeof b.date === 'string' ? b.date : '',
        kg: Math.min(numOr(b.kg, 0), BW_MAX_KG),
        demo: !!b.demo
      });
    });
}

/** The body measurements a save holds, each checked. */
function cleanMeasurements(listed: unknown[]): Measurement[] {
  // As the weigh-ins: numbered among those kept, each with a date.
  return listed
    .filter(m0 => {
      const m = rec(m0);
      return !!m && isDate(m.date);
    })
    .map((m0, mi) => {
      const m = rec(m0) || {};
      const o: Measurement = {
        id: typeof m.id === 'string' ? fixId(m.id) : did('m', m0, mi),
        date: typeof m.date === 'string' ? m.date : '',
        demo: !!m.demo
      };
      for (const [k] of MEAS) {
        const v = numOr(m[k], NaN);
        // A site MEAS lists, written as an assignment writes it, in MEAS order.
        if (isNum(v) && v > 0) Object.assign(o, { [k]: Math.min(v, MEAS_MAX_CM) });
      }
      return keepExtra(m0, o, KNOWN_MEAS);
    });
}

/* Breaks as stored (breaks.ts): a span with a kind and two dates, its start not after its end, or a skip of a routine's
   day on a date with the moment it was made (every skip the app makes has it; one without is not the app's); anything
   else is dropped. Each record's id is made from its own fields (spanOf, skipOf), never read, so two phones name one
   break the same way and a damaged id cannot split it; of two with one id the first in the stored order is kept. Kept
   in one order on every phone and in one key order, the newest LIMITS.breaks. */
/** The breaks a save holds, each checked. */
function cleanBreaks(listed: unknown[]): Break[] {
  const out: Break[] = [];
  for (const x0 of listed) {
    const x = rec(x0);
    if (!x) continue;
    if ((x.k === 'rest' || x.k === 'deload') && isDate(x.from) && isDate(x.to) && String(x.from) <= String(x.to))
      out.push(spanOf(x.k, String(x.from), String(x.to)));
    else if (
      x.k === 'skip' &&
      isDate(x.on) &&
      typeof x.r === 'string' &&
      typeof x.day === 'string' &&
      x.day &&
      typeof x.t === 'number' &&
      Number.isInteger(x.t) &&
      x.t > 0
    )
      out.push(skipOf(String(x.on), fixId(x.r), x.day, x.part === 2 ? 2 : undefined, x.t));
  }
  /* A day is in one break at most: spans from two tabs, two phones or a first sign-in that cross are read in date
     order, each later one taking its days from those before it, as setting it would have (withSpan). */
  const once = firstOfEach(sortedBreaks(out));
  let kept: Break[] = once.filter(b => b.k === 'skip');
  for (const b of once) if (b.k !== 'skip') kept = withSpan(kept, b);
  return kept.slice(-LIMITS.breaks);
}
/** A list with one record an id, the first of each. */
function firstOfEach<X extends { id: string }>(list: readonly X[]): X[] {
  const seen = new Set<string>();
  return list.filter(x => !seen.has(x.id) && !!seen.add(x.id));
}
/** The areas cleared with Ease Back In a save holds: an area (the id) and a date each, one an area, the newest LIMITS.ease. */
function cleanEase(listed: unknown[]): Ease[] {
  const out: Ease[] = [];
  for (const x0 of listed) {
    const x = rec(x0);
    if (x && isMuscleOrJoint(x.id) && isDate(x.on)) out.push({ id: String(x.id), on: String(x.on) });
  }
  out.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return firstOfEach(out).slice(-LIMITS.ease);
}
/** The plans weeks ended with a save holds: the first day of the week when it was kept (the id; the week the lifter's
    first weekday then began), the routine in use ('' in Freestyle, which plans one) and a whole number of workouts each,
    one a week, in date order, the newest LIMITS.weekPlans. */
function cleanWeekPlans(listed: unknown[]): WeekPlan[] {
  const out: WeekPlan[] = [];
  for (const x0 of listed) {
    const x = rec(x0);
    const n = x ? x.n : null;
    const r = x && typeof x.r === 'string' ? (x.r ? fixId(x.r) : '') : null;
    if (!x || r === null || !isDate(x.id)) continue;
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= LIMITS.weekPlan && (r || n === 1))
      out.push({ id: String(x.id), r, n });
  }
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return firstOfEach(out).slice(-LIMITS.weekPlans);
}

/** An injury's fields this build knows that may be absent: one that is not a date is dropped, not kept as unknown. */
const INJURY_KNOWN: ReadonlySet<string> = new Set(['ask', 'to']);
/** The injuries a save holds, each checked. */
function cleanInjuries(listed: unknown[]): Injury[] {
  /* As the weigh-ins: numbered among those kept, each a muscle or a joint (the filter), the '' never reached. Every
     build dates an injury as it is flagged; one with no valid date (a damaged save) keeps its flag, which holds the
     lifts that load it, with no date ('', Today then says no "since"), never the date of the phone reading it: two
     phones would read one log two ways (normalize also runs in the sync's comparison). */
  const all = listed
    .filter(x0 => {
      const x = rec(x0);
      return !!x && isMuscleOrJoint(x.m);
    })
    .map((x0, xi) => {
      const x = rec(x0) || {};
      return keepExtra(
        x0,
        {
          id: typeof x.id === 'string' ? fixId(x.id) : did('j', x0, xi),
          m: typeof x.m === 'string' ? x.m : '',
          note: typeof x.note === 'string' ? x.note : '',
          date: typeof x.date === 'string' && isDate(x.date) ? x.date : '',
          // The day Today asks how to come back: absent unless a length was picked, so older injuries hash as before.
          ...(isDate(x.ask) ? { ask: String(x.ask) } : {}),
          // The day it was cleared: absent while it is looked after.
          ...(isDate(x.to) ? { to: String(x.to) } : {})
        },
        INJURY_KNOWN
      );
    });
  /* One injury an area, as flagging an area again keeps it (actsbreak.ts): two that two phones, two tabs or a first
     sign-in flagged on one area are one, with the first day and the note of the one flagged first (the earlier date,
     then the earlier id), the other's note where its own is empty, and the ask of the one flagged later, so nothing
     typed is lost. */
  const first = (a: Injury, b: Injury): boolean => a.date < b.date || (a.date === b.date && a.id < b.id);
  /* One being looked after an area: a cleared one is a record of days past, kept beside it, once by its id. */
  const byArea = new Map<string, Injury>();
  const past = new Map<string, Injury>();
  for (const j of all) {
    if (j.to !== undefined) {
      if (!past.has(j.id)) past.set(j.id, j);
      continue;
    }
    const was = byArea.get(j.m);
    if (!was) {
      byArea.set(j.m, j);
      continue;
    }
    const keep = first(j, was) ? j : was,
      then = keep === j ? was : j;
    const joined: Injury = { ...keep, note: keep.note || then.note };
    const ask = then.ask !== undefined ? then.ask : keep.ask;
    if (ask !== undefined) joined.ask = ask;
    byArea.set(j.m, joined);
  }
  // Each area once, where it first stood in the list; the cleared ones after, the newest LIMITS.injuriesPast.
  const out: Injury[] = [];
  for (const j of all) {
    const k = j.to === undefined ? byArea.get(j.m) : undefined;
    if (k && !out.includes(k)) out.push(k);
  }
  return [...out, ...[...past.values()].slice(-LIMITS.injuriesPast)];
}

/** The log's lists absent when empty, which a fresh log does not hold. */
const OPTIONAL_LISTS = ['breaks', 'ease', 'weekPlans'] as const;
/** The fields of a save this build does not know, within the limits a record's unknown fields have. */
function unknownFields(s: Rec, f: Fresh): Rec {
  /* The fields this build does not know, kept as they came and after its own,
     as a spread of the save over the fresh log puts them. Former bests
     belonged to the Comeback tracker, which V had removed, with any that were
     saved. Older saves, backups and cloud copies
     still carry them, so they are dropped here on every load, import and
     merge. */
  const rest: Rec = { ...s };
  for (const k of Object.keys(f)) delete rest[k];
  for (const k of OPTIONAL_LISTS) delete rest[k];
  delete rest.priors;
  // Kept within the limits a record's unknown fields have.
  const extra: Rec = {};
  extraInto(rest, extra);
  return extra;
}

/* Every field below is validated rather than trusted. Checking only that five
   keys are arrays let a backup containing sessions:[{}] import cleanly and
   then throw inside IDX() on the first render, leaving the app unusable with
   no obvious way back. normalize() runs on both load
   and import, so this also protects against a half-written localStorage
   record. Anything unusable is dropped; the count is reported to the caller
   via normalize.dropped. Each record is built against its type, so the
   compiler checks every field a reader relies on, rather than one cast to the
   State at the end. */
/** A save read as every build reads it (above); `normalize.dropped` counts the damaged records the last call left out. */
export function normalize(input: unknown): State {
  const f = freshState();
  normalize.dropped = 0;
  // A new device and Erase everything both start here, fully normalized:
  // the raw fresh state lacks fields (section order, folds) every view reads.
  const s: Rec = rec(input) || f;
  // drop() is one record; drop(n) is n, and drop(0) is none, not 1.
  const drop = (n?: number): void => {
    normalize.dropped += n == null ? 1 : Math.max(0, n);
  };
  // The save as it came over the fresh log: each field read from here, and those this build does not know kept as they came.
  const raw: Rec = { ...f, ...s };
  const settings = cleanSettings(s, f);
  // Each list as it came, or none.
  const list = (k: string): unknown[] => arr(raw[k]) || [];

  const removedLib = settings.removedLib;
  // The library's own records go in beside the lifter's (cleanExercises).
  const exercises = cleanExercises(list('exercises'), s, removedLib);

  // Numbered among the routines kept, as each one with no id of its own is named by its place (did).
  const kept: Routine[] = list('routines')
    .filter(r0 => {
      const r = rec(r0);
      return !!r && Array.isArray(r.days);
    })
    .map((r0, ri) => cleanRoutine(r0, ri));
  /* A save with no routine left gets the one a new install starts with, read
     as any routine is (added as made, its items would lack the superset
     field the next load gives them). */
  const routines: Routine[] = kept.length ? kept : [cleanRoutine(starterRoutine(), 0)];

  let trash = cleanTrash(list('trash'));
  const before = list('sessions').length;
  let sessions: Session[] = list('sessions')
    .filter(x => okSess(rec(x)))
    .map((x, i) => cleanSess(x, i))
    .filter(ss => ss.ex.length);
  drop(before - sessions.length);
  let cardio: CardioEntry[];
  ({ sessions, cardio, trash } = reviveEdited(sessions, list('cardio'), trash));
  sessions = dedupe(sessions, 'session', x => x.ex.reduce((a, b) => a + b.sets.length, 0), trash, oneSession);
  cardio = dedupe(cardio, 'cardio', x => x.min, trash);

  const bBefore = list('bodyweights').length;
  const bodyweights = cleanBodyweights(list('bodyweights'));
  drop(bBefore - bodyweights.length);

  const mBefore = list('measurements').length;
  const measurements = cleanMeasurements(list('measurements'));
  drop(mBefore - measurements.length);

  /* The draft is rendered by the logger, which reads plan, lastR and every set
     field directly. A check that only confirmed ex was an array let an imported
     backup carrying a half-written draft throw on first paint with no way
     back, so it is rebuilt field by field (cleanDraft); anything else is no
     workout in progress (a false, a 0 or an empty string, which no build
     writes, too). */
  const d = rec(raw.draft);
  const draft = d && Array.isArray(d.ex) && typeof d.date === 'string' && isDate(d.date) ? cleanDraft(d, d.date) : null;
  const injuries = cleanInjuries(arr(raw.injuries) || []);
  /* The rest weeks and the deload week older builds marked are breaks like any other: read into the log's own list, as
     spans of their week on the days no break of the lifter's own holds (as the lifter's were read before theirs), and
     kept nowhere else, so a break has one home and every phone and tab joins it as the record it is. */
  const settingsIn = rec(s.settings);
  const restWeeks = settingsIn
    ? [...new Set(strings(arr(settingsIn.restWeeks) || [], isDate))].sort().slice(-LIMITS.restWeeks)
    : [];
  const dw = raw.deloadWeek;
  let breaks = cleanBreaks(list('breaks'));
  for (const w of restWeeks) breaks = withGaps(breaks, spanOf('rest', w, addDays(w, WEEK_DAYS - 1)));
  if (typeof dw === 'string' && isDate(dw)) breaks = withGaps(breaks, spanOf('deload', dw, addDays(dw, WEEK_DAYS - 1)));
  breaks = breaks.slice(-LIMITS.breaks);
  const ease = cleanEase(list('ease'));
  const weekPlans = cleanWeekPlans(list('weekPlans'));
  const ar = raw.activeRoutineId;
  const want = typeof ar === 'string' ? fixId(ar) : null;
  const activeRoutineId = want != null && routines.some(r => r.id === want) ? want : routines[0].id;
  const extra = unknownFields(s, f);
  return {
    version: STATE_VERSION,
    settings,
    exercises,
    routines,
    activeRoutineId,
    sessions,
    bodyweights,
    measurements,
    draft,
    // Read into the breaks above; the field stays for the documents older builds read.
    deloadWeek: null,
    injuries,
    cardio,
    trash,
    // Rest and deload days and workouts skipped (breaks.ts), areas cleared with Ease Back In, and the plans weeks ended
    // with where it changed during them: each a list of records, absent when empty, so a log with none is as before.
    ...(breaks.length ? { breaks } : {}),
    ...(ease.length ? { ease } : {}),
    ...(weekPlans.length ? { weekPlans } : {}),
    ...extra
  };
}
normalize.dropped = 0;
