/* The open sheet: one type for every sheet the page can show, each kind
   with the fields its sheet draws and its actions read and write, so each
   kind says what it holds, and an action reads a sheet's fields only after
   checking its kind. */

import type { Exercise, Day } from './types';
import type { RoutineUpdate } from './plans';
import type { ImpMap, ImpRead } from './importing';

/** What any sheet may carry: something typed in it, which only its Cancel lets go of (page.ts sheetHeld), the sheet it was opened over, kept as it was for Cancel to go back to, and More options opened by hand. */
interface SheetBase {
  dirty?: boolean | undefined;
  back?: Modal | null | undefined;
  moreOpen?: boolean | undefined;
}

/** A question: what it asks, its answer, and a second answer when it has one. */
export interface ConfirmSheet {
  title: string;
  body: string;
  okLabel: string;
  danger?: boolean | undefined;
  alt?: { label: string; quiet?: boolean | undefined; only?: boolean | undefined } | null | undefined;
  /** Something the first answer can also do, off until switched on. */
  also?: { label: string; sub: string; on: boolean } | undefined;
}

/** A question as it is open: what its answers do, and what closing it without one does (a question the sync asked reads that as Cancel). */
interface ConfirmModal extends SheetBase, ConfirmSheet {
  kind: 'confirm';
  /** The first answer, told whether "also" was switched on. */
  fn: (also: boolean) => void;
  alt?: { label: string; fn: () => void; quiet?: boolean | undefined; only?: boolean | undefined } | null | undefined;
  onClose?: (() => void) | undefined;
  answered?: boolean | undefined;
}

/** A block of text to copy (a backup, a report) or to paste (an import). */
export interface TextSheet {
  title: string;
  help: string;
  text?: string | undefined;
  readonly?: boolean | undefined;
  /** The text is the backup: copied, it records a backup made (Settings' last backup, Backup due). Absent on every other text. */
  backup?: true | undefined;
}

/** The exercise library as it is open: what it adds to or swaps, its search and filters, and its title. */
export interface PickerSheet {
  mode: string;
  title: string;
  q?: string | undefined;
  /** The muscle, and the equipment, the list is narrowed to under More Filters. */
  m?: string | undefined;
  e?: string | undefined;
  /** The part of the body its chip narrows the list to, or the lifter's own exercises. */
  part?: string | undefined;
  /** Narrowed to the most common lifts, or the less common. */
  common?: string | undefined;
  /** More Filters open. */
  more?: boolean | undefined;
  /** The day of the routine shown in Plan the lift goes on (addDay, library). */
  day?: number | undefined;
  /** Added to that day's second workout (addDay on a fixed-weekday routine). */
  pm?: true | undefined;
  /** The routine item swapped (swapItem). */
  uid?: string | undefined;
  /** The session's exercise swapped (swapBlock). */
  b?: number | undefined;
  /** The sets the lift is added with, the library closed once it is (addDay from the coach's "Other Lifts"). */
  sets?: number | undefined;
  /** Added with one set row (addBlock from Add an old best, 380). */
  one?: true | undefined;
}

/** The picker, with the answer to "Every set is logged": move the sets to the new exercise, or add it after. */
export interface PickerModal extends SheetBase, PickerSheet {
  kind: 'picker';
  all?: 'move' | 'add' | undefined;
}

/** An exercise in the editor: the saved fields, and the number fields as typed, which Save reads (numIn). The kind,
    load, timed and assisted fields hold as typed (a select writes its option's value, '' or 'auto' for the
    default; a checkbox writes true or false). */
export interface ExEdit extends Omit<Exercise, 'kind' | 'load' | 'timed' | 'assist'> {
  kind?: Exercise['kind'] | '' | undefined;
  load?: Exercise['load'] | 'auto' | undefined;
  timed?: boolean | undefined;
  assist?: boolean | undefined;
  incRaw?: string | undefined;
  maxRaw?: string | undefined;
  barRaw?: string | undefined;
  bwfRaw?: string | undefined;
}

/** The editor sheet: new from the library or a picker, or a saved exercise. */
export interface ExEditSheet {
  isNew: boolean;
  e: ExEdit;
  /** The picker it was opened from, which Cancel returns to and Save adds to. */
  back?: PickerModal | null | undefined;
  /** The library on Plan it was opened from, which Save adds to. */
  into?: PickerModal | undefined;
  /** More options opened or closed by hand. */
  moreOpen?: boolean | undefined;
}

/** What the recap of a workout just saved shows (recap.ts). */
export interface RecapSheet {
  title: string;
  /** The day it was saved under. */
  on: string;
  /** What was done and how long it took, in a line. */
  meta: string;
  prs: readonly { name: string; was: string; what: string; more: readonly string[] }[];
  /** Each lift done, its sets, and what it won, if anything. */
  did: readonly { name: string; sets: string; got: string; pr?: string | undefined }[];
  /** The week against its plan, and the streak it makes; null where neither says anything. */
  week: { done: number; of: number; title: string; line: string } | null;
  /** What else there is to know. */
  lines: readonly string[];
  /** The way to Rewards, with what the workout earned or the reward closest; none after a first workout. */
  rewards?: string | undefined;
  /** The days it asks about: "Was this a lighter week?" */
  lighter?: { from: string; to: string } | undefined;
  /** What the workout changed of its day, each kept in the plan or not. */
  upd: RoutineUpdate | null;
  /** The ones kept so far, and the day as it was before. */
  kept: string[];
  was?: Day | undefined;
  /** Say, once on this phone, that reps in reserve can be switched: from 'off', turned on; from 'on', it is optional;
      'blank', on and left blank on nearly every set of the last workouts, it can be turned off. */
  rirTip?: 'on' | 'off' | 'blank' | undefined;
}

/** The account sheet's pages: sign in, create an account, a reset link, a new password, a message, waiting for the confirmation, and where the app is used. */
export type AcctMode = 'signin' | 'signup' | 'forgot' | 'newpw' | 'sent' | 'wait' | 'where';

/** The account sheet: its page, the fields as typed, its error and whether a request is out, the code field once a sign-in asks for it, a message page's words, and the sheet it goes back to. */
export interface AccountModal extends SheetBase {
  kind: 'account';
  mode: AcctMode;
  email?: string | undefined;
  pw?: string | undefined;
  code?: string | undefined;
  err?: string | undefined;
  busy?: boolean | undefined;
  needCode?: boolean | undefined;
  title?: string | undefined;
  msg?: string | undefined;
  /** A problem report it was opened from: signing in goes back to it, with what was typed. */
  back?: FeedbackModal | undefined;
  /** Where do you use Ironlog? was answered (closing it unanswered signs this browser out). */
  answered?: boolean | undefined;
}

/** A problem report: its kind, the text and screenshot, where it was opened from, and the sending. */
export interface FeedbackModal extends SheetBase {
  kind: 'feedback';
  cat: string;
  msg: string;
  shot: string | null;
  from: string;
  ex?: string | null | undefined;
  crash?: boolean | undefined;
  sent?: boolean | undefined;
  copied?: boolean | undefined;
  busy?: boolean | undefined;
  err?: string | undefined;
  /** The report's key, made when it is first sent and sent again with it. */
  cid?: string | undefined;
}

/** One report in the owner's inbox, as the table returns it. */
export interface FbItem {
  id?: unknown;
  created_at?: string | null | undefined;
  category: string;
  message: string;
  reply_to?: string | null | undefined;
  context?: unknown;
  screenshot?: string | null | undefined;
  issue_url?: string | null | undefined;
}

/** The import sheet, before anything is read: the pasted text and what went wrong. */
export interface ImpInputModal extends SheetBase {
  kind: 'imp';
  step: 'input';
  text: string;
  err: string;
}

/** A table's rows and the column chosen for each field. */
export interface ImpTable {
  rows: string[][];
  map: ImpMap;
}

/** The import preview: what was read, the table it came from, each name's exercise (an id, or 'new') and a new one's guessed muscle and equipment, the unit, and the date for sessions with none. */
export interface ImpPreviewModal extends SheetBase {
  kind: 'imp';
  step: 'preview';
  res: ImpRead;
  tab: ImpTable | null;
  pick: Record<string, string>;
  guess: Record<string, { primary: string; equip: string; assist?: true | undefined }>;
  unit: 'kg' | 'lb';
  unitKnown: boolean;
  date: string;
  /** The sessions that match a day of the routine in use join it; false keeps them as freestyle. */
  join: boolean;
}

/** Take a Break's sheet: the kind picked; for a deload or rest its days, the calendar's first Monday and whether the
    next day tapped ends the span; for an injury its area and length in days (0 until cleared). */
export interface BreakSheet {
  k: 'deload' | 'rest' | 'injury';
  from: string;
  to: string;
  wk: string;
  end?: true | undefined;
  /** The days are being picked on the calendar, whatever their number. */
  cal?: true | undefined;
  area: string;
  /** The body and the muscles shown, to flag a muscle. */
  body?: true | undefined;
  len: number;
  /** An injury's note as typed, kept while the sheet is drawn again. */
  note: string;
}

/** Every sheet, by its kind. */
export type Modal =
  | AccountModal
  | FeedbackModal
  | ConfirmModal
  | PickerModal
  | ImpInputModal
  | ImpPreviewModal
  | (SheetBase & { kind: 'install'; how?: string | undefined })
  | (SheetBase & {
      kind: 'icon' | 'cardio' | 'pickToday' | 'pickEx' | 'checkin' | 'wkmenu' | 'photo' | 'sched' | 'planSets';
    })
  | (SheetBase & BreakSheet & { kind: 'brk' })
  // Back from an injury: the injury record, and how to come back.
  | (SheetBase & { kind: 'injback'; id: string })
  /* first: opened from the first pages, where the app's tabs are not open yet. */
  | (SheetBase & { kind: 'menu'; first?: true | undefined })
  | (SheetBase & { kind: 'guide'; open?: string | undefined })
  | (SheetBase & { kind: 'calendar'; ym: string; top?: true | undefined })
  /* old: Add an old best, a past Freestyle workout of one lift and one set. */
  | (SheetBase & { kind: 'past' | 'day'; date: string; old?: true | undefined })
  | (SheetBase & { kind: 'fbInbox'; items: FbItem[] | null; err?: string | undefined })
  | (SheetBase & ExEditSheet & { kind: 'exEdit' })
  | (SheetBase & { kind: 'exMus' | 'goal' | 'liftWhat'; exId: string })
  | (SheetBase & { kind: 'liftNotes'; exId: string; mk: string })
  | (SheetBase & { kind: 'libOne'; exId: string; from: PickerModal | null })
  | (SheetBase & { kind: 'bmenu'; b: number })
  | (SheetBase & RecapSheet & { kind: 'recap'; sid: string })
  | (SheetBase & { kind: 'finish' })
  /* Stats' own sheets: All-Time Bests, Week by Week and Block Length. */
  | (SheetBase & { kind: 'bests' | 'weekSets' | 'blockLen' })
  /* days: the days a week the ready-made routines are listed for; 0 for all of them. */
  | (SheetBase & {
      kind: 'templates';
      from?: string | undefined;
      imported?: boolean | undefined;
      days?: number | undefined;
    })
  // A ready-made routine picked: the weekdays its workouts are on, Monday 0, or none.
  | (SheetBase & { kind: 'whenTrain'; k: string; from?: string | undefined; on: readonly number[] })
  // "Build Your Own": its name, the days its workouts are on, and their names in order, as typed so far.
  | (SheetBase & {
      kind: 'routineNew';
      from?: string | undefined;
      name: string;
      weekly: boolean;
      on: readonly number[];
      names: string[];
    })
  // A routine, and a day of the one Plan shows, by id: what can be done with it.
  | (SheetBase & { kind: 'routine' | 'dayOpts' | 'dayOrder' | 'restDay'; id: string })
  | (SheetBase & { kind: 'rename'; of: 'routine' | 'day' | 'pm'; id: string })
  | (SheetBase & { kind: 'dayPlace'; id: string; copy?: true | undefined })
  // A new day: its weekday, and, once it starts from another, its name as typed.
  | (SheetBase & { kind: 'addDay'; at?: number | undefined })
  | (SheetBase & { kind: 'dayFrom'; v: 'ready' | 'copy'; at: number; name: string })
  | (SheetBase & { kind: 'quick'; b: number; text?: string | undefined; err?: string | undefined })
  // What a planned exercise's sets can be filled in as, by its place in the routine.
  | (SheetBase & { kind: 'setStyle'; uid: string })
  // The training max of a lift whose plan takes percents of one, from its card in a workout.
  | (SheetBase & { kind: 'planMax'; exId: string; b: number })
  // "Weight and Equipment": all that the weight of a workout's lift goes by, from the block it is on.
  | (SheetBase & { kind: 'equip'; exId: string; b?: number | undefined })
  // "Sets, Reps, and Rest" of a workout's lift: its item in the routine.
  | (SheetBase & { kind: 'sets'; uid: string })
  /* The machines a session's lift was done on, to pick today's (390 C): the block it is on, and the machine being named.
     While it is: whether the one it is the same as is being picked (`join`), and where the name typed is another machine's
     (`taken`, its key), what was typed. */
  | (SheetBase & {
      kind: 'machine';
      b: number;
      naming?: string | undefined;
      join?: true | undefined;
      taken?: string | undefined;
      name?: string | undefined;
      setup?: string | undefined;
    })
  /* Make a Variation of lift `exId`: from a workout's card `b` (made and swapped in) or from Edit Exercise (`back`, made
     and saved); `edit` the id of a variation that counts with it, opened to rename. The name as typed and whether it
     counts with the lift are kept while the sheet is open. */
  | (SheetBase & {
      kind: 'variation';
      exId: string;
      name: string;
      with: boolean;
      b?: number | undefined;
      edit?: string | undefined;
    })
  | (SheetBase & {
      kind: 'cal';
      b: number;
      w?: string | undefined;
      at?: string | undefined;
      pred?: number | undefined;
      total?: string | undefined;
      err?: string | undefined;
    })
  | (SheetBase & {
      kind: 'short';
      mins?: number | null | undefined;
      temp?: string | undefined;
      applied?: boolean | undefined;
    })
  | (SheetBase & { kind: 'note'; bi: number; title: string; text?: string | undefined })
  // A picture on a note, shown large: its id, and the exercise it is on, or null for the workout's notes.
  | (SheetBase & { kind: 'pic'; id: string; at: number | null; ro?: true | undefined })
  // Your bodyweight, asked for where a bodyweight lift reads it: the lift that asked, when one did.
  | (SheetBase & { kind: 'bw'; ex?: string | undefined; date?: string | undefined })
  | (SheetBase & { kind: 'trash' })
  | (SheetBase & { kind: 'startAlt'; di?: number | undefined; free?: boolean | undefined; part?: 2 | undefined })
  /** Limited equipment for a day of the plan, or, `now`, for the workout open. */
  | (SheetBase & { kind: 'eq'; day: number; equip: string[]; part?: 2 | undefined; now?: true })
  | (SheetBase & TextSheet & { kind: 'text' });

/** A sheet's kind. */
export type ModalKind = Modal['kind'];

/** The sheet of one kind. */
export type ModalOf<K extends ModalKind> = Extract<Modal, { kind: K }>;
