/* ---------- pictures on notes ----------
   A picture added to an exercise's note or the workout's notes lives on this
   phone only (V, 2026-11-01: "Phone only for now"): its bytes in IndexedDB,
   its id in the log (`pics` on the session and on each exercise), so a move,
   a swap, Finish and an edit from History carry it with no bookkeeping, Undo
   takes a picture off and puts it back, and a later release can sync the
   bytes by the ids already saved. A phone that does not hold a
   picture's bytes (another phone on the account, a backup restored) shows
   nothing for it.

   Every picture is decoded and drawn again as a JPEG before it is kept
   (V's security ask): what is kept is pixels and nothing else,
   so a photo's location and camera data, and anything hidden in the file,
   never reach storage. SVG is refused (it can carry script), as is anything
   the browser cannot decode as an image. Nothing here sends a picture
   anywhere.

   Bytes no longer named by the log (a picture taken off, a session deleted)
   are kept PIC_KEEP_DAYS after they were last named, longer than Undo and
   Recently deleted reach, then dropped; Erase everything drops them at once.
   Each picture belongs to the log it was last named by: the account's log
   (cloud.acct) or the phone's own (''). Only that log can let it go, so a
   picture whose log has gone to the account at a sign-out, or been kept
   aside for another account, stays until that log is back on the phone
   (not gone fifty days after a sign-out). */

import { arr, isPicId, rec } from './records';
import { log, parkedRec, picRowsRead, picRowsWrite } from './storage';
import { cloud, state } from './store';
import { uid, DAY_MS } from './util';

/** The longest side a kept picture is drawn at, in pixels: sharp on a phone, a few hundred kilobytes as a JPEG. */
const PIC_EDGE = 1600;
/** The JPEG quality a picture is kept at. */
const PIC_QUALITY = 0.82;
/** The largest file accepted before decoding, in bytes: a phone photo is a few megabytes; more is not a photo. */
const PIC_IN_MAX = 40 * 1024 * 1024;
/** Days a picture's bytes are kept after the log last named it: past Undo's 7 days and Recently deleted's 30. */
const PIC_KEEP_DAYS = 45;

interface PicRow {
  id: string;
  blob: Blob;
  w: number;
  h: number;
  t: number;
  seen: number;
  /** The log it belongs to: the account's id, or '' for the phone's own. */
  own: string;
  /** Its bytes, when it is kept as bytes because this browser's store refused the picture itself. */
  bytes?: ArrayBuffer;
}

/* A browser whose IndexedDB refuses a Blob keeps the picture's bytes
   instead, with its type (WebKit run in private contexts, as on GitHub's
   runs, could add no picture). Once a Blob is refused, the rest
   of the visit keeps bytes, so the refusal is logged once. A Blob is kept
   wherever the browser takes one: the browser then holds it on disk, not in
   the page's memory. */
let asBytes = false;
/** A row as it is written to the store: the picture itself, or its bytes and type where the store refused it. */
function storedForm(r: PicRow): object {
  const { blob, bytes, ...rest } = r;
  return bytes ? { ...rest, bytes, type: blob.type || 'image/jpeg' } : { ...rest, blob };
}

/** The log on the phone now: the account it belongs to, or '' when it is the phone's own. */
const owner = (): string => cloud.acct || '';

const rows = new Map<string, PicRow>();
const urls = new Map<string, string>();
let ready = false;

/** A row read back from the store, checked field by field, or null. */
function rowOf(v: unknown): PicRow | null {
  const r = rec(v);
  if (!r || typeof r.id !== 'string' || !isPicId(r.id)) return null;
  const bytes = r.bytes instanceof ArrayBuffer ? r.bytes : undefined;
  const blob =
    r.blob instanceof Blob
      ? r.blob
      : bytes
        ? new Blob([bytes], { type: typeof r.type === 'string' && r.type ? r.type : 'image/jpeg' })
        : null;
  if (!blob) return null;
  const n = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  return {
    id: r.id,
    blob,
    ...(bytes ? { bytes } : {}),
    w: n(r.w),
    h: n(r.h),
    t: n(r.t),
    seen: n(r.seen) || n(r.t),
    own: typeof r.own === 'string' ? r.own : ''
  };
}

/** Reads the pictures kept on this phone, once at start; the page draws them when they are in. */
export async function picsStart(): Promise<void> {
  for (const v of await picRowsRead()) {
    const r = rowOf(v);
    if (r) rows.set(r.id, r);
  }
  ready = true;
  picsTidy().catch((e: unknown) => {
    log('pics-tidy', e);
  });
}

/* Another tab of the app on this phone adds pictures to the same store, and
   this tab read it at start: so it is read again before a note's room is
   counted for a picture added here, and when the other tab's change arrives
   or the page comes back to the front (events.ts). Only pictures found are
   added: one dropped by the other tab stays drawn here until a reload, and a
   read that began before this tab's own write cannot drop that write. */
/** Reads the pictures kept on this phone again, adding any another tab kept: true when one was found. */
export async function picsRefresh(): Promise<boolean> {
  if (!ready) return false;
  let found = false;
  for (const v of await picRowsRead()) {
    const r = rowOf(v);
    if (r && !rows.has(r.id)) {
      rows.set(r.id, r);
      found = true;
    }
  }
  return found;
}

/** Whether this phone holds a picture's bytes. */
const picHere = (id: string): boolean => rows.has(id);

/** The address the page shows a picture by, made once per picture and visit, or null when this phone does not hold it. */
export function picUrl(id: string): string | null {
  const r = rows.get(id);
  if (!r) return null;
  let u = urls.get(id);
  if (!u) {
    u = URL.createObjectURL(r.blob);
    urls.set(id, u);
  }
  return u;
}

/** The ids of a note's pictures that this phone holds, in the order they were added. */
export const picsShown = (ids: readonly string[] | undefined): string[] => (ids || []).filter(picHere);

/** Why a file cannot be a picture, in the words Add picture says, or null. */
function picRefusal(f: Blob): string | null {
  const type = (f.type || '').toLowerCase();
  if (type === 'image/svg+xml' || !type.startsWith('image/'))
    return 'Only photos can be added: JPEG, PNG, HEIC, or WebP.';
  if (f.size > PIC_IN_MAX) return 'That file is too large to be a photo.';
  return null;
}

/** The picture decoded: an image the canvas can draw, with its size, or null when the browser cannot read it as one. */
async function decode(f: Blob): Promise<{ img: CanvasImageSource; w: number; h: number; done: () => void } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(f);
      return { img: b, w: b.width, h: b.height, done: () => b.close() };
    } catch (e) {
      // Some browsers decode a format through an image element that createImageBitmap refuses; that is tried next.
      log('pics-decode', e);
    }
  }
  const u = URL.createObjectURL(f);
  try {
    const im = new Image();
    im.decoding = 'async';
    im.src = u;
    await im.decode();
    return { img: im, w: im.naturalWidth, h: im.naturalHeight, done: () => URL.revokeObjectURL(u) };
  } catch (e) {
    // Not an image the browser can read: refused, with the reason kept.
    log('pics-decode', e);
    URL.revokeObjectURL(u);
    return null;
  }
}

/** The most pixels a photo is read at to be shrunk: an iPhone's canvas holds about 16.7 million, so a larger photo is first drawn smaller. */
const READ_PX = 16_000_000;

/* A photo shrunk by giving each new pixel the average of every pixel it covers, worked out here rather than left to
   the browser: WebKit, every iPhone's browser, shrinks by reading one pixel of each several, so a photo shrunk 3
   times came out grainy and fine lines in bands. Rows are added up one new row at a time, so the only large memory
   is the photo itself. */
/** The values of one pixel in an ImageData: red, green, blue and alpha. */
const RGBA = 4;

/** `src` shrunk into `out` by area average (above); `out` returned. */
function areaShrink(src: ImageData, out: ImageData): ImageData {
  const sw = src.width,
    sh = src.height,
    w = out.width,
    h = out.height,
    s = src.data,
    o = out.data;
  const fx = sw / w,
    fy = sh / h,
    per = 1 / (fx * fy);
  const row = new Float32Array(sw * RGBA);
  const px = new Float32Array(RGBA);
  for (let y = 0; y < h; y++) {
    row.fill(0);
    const y0 = y * fy,
      y1 = y0 + fy;
    for (let sy = Math.floor(y0); sy < Math.min(sh, Math.ceil(y1)); sy++) {
      const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
      const at = sy * sw * RGBA;
      for (let i = 0; i < sw * RGBA; i++) row[i] += s[at + i] * wy;
    }
    for (let x = 0; x < w; x++) {
      const x0 = x * fx,
        x1 = x0 + fx,
        k = (y * w + x) * RGBA;
      px.fill(0);
      for (let sx = Math.floor(x0); sx < Math.min(sw, Math.ceil(x1)); sx++) {
        const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
        for (let c = 0; c < RGBA; c++) px[c] += row[sx * RGBA + c] * wx;
      }
      for (let c = 0; c < RGBA; c++) o[k + c] = px[c] * per;
    }
  }
  return out;
}

/* Every photo the app keeps, a note's picture or the profile photo,
   goes through this one redraw, so the refusals and the stripping of a
   photo's hidden data are the same for both. `square` crops the middle of
   the photo to a square first, as a profile photo is shown in a circle. */
/** A photo decoded and drawn again as a JPEG whose longest side is at most `edge`, or why it could not be. */
export async function jpegOf(
  f: Blob,
  edge: number,
  quality: number,
  square = false
): Promise<{ blob: Blob; w: number; h: number } | { why: string }> {
  const no = picRefusal(f);
  if (no) return { why: no };
  const d = await decode(f);
  if (!d || !(d.w > 0 && d.h > 0)) return { why: 'That file could not be read as a photo.' };
  const side = Math.min(d.w, d.h);
  const sw = square ? side : d.w,
    sh = square ? side : d.h;
  const k = Math.min(1, edge / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k)),
    h = Math.max(1, Math.round(sh * k));
  // The photo read at its own size, or drawn smaller first when it is too large to read whole.
  const r = Math.min(1, Math.sqrt(READ_PX / (sw * sh)));
  const rw = Math.max(w, Math.round(sw * r)),
    rh = Math.max(h, Math.round(sh * r));
  const rc = document.createElement('canvas');
  rc.width = rw;
  rc.height = rh;
  const rx = rc.getContext('2d', { willReadFrequently: true });
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d');
  if (!rx || !cx) {
    d.done();
    return { why: 'This phone could not prepare the photo.' };
  }
  rx.imageSmoothingEnabled = true;
  rx.imageSmoothingQuality = 'high';
  rx.drawImage(d.img, (d.w - sw) / 2, (d.h - sh) / 2, sw, sh, 0, 0, rw, rh);
  d.done();
  cx.putImageData(areaShrink(rx.getImageData(0, 0, rw, rh), cx.createImageData(w, h)), 0, 0);
  // The large canvas is let go at once: a phone holds only so much canvas at a time.
  rc.width = rc.height = 0;
  const blob = await new Promise<Blob | null>(res => cv.toBlob(res, 'image/jpeg', quality));
  if (!blob) return { why: 'This phone could not prepare the photo.' };
  return { blob, w, h };
}

/** Keeps a photo on this phone, drawn again as a JPEG no larger than PIC_EDGE: its new id, or why it was not kept. */
export async function picAdd(f: Blob): Promise<{ id: string } | { why: string }> {
  const j = await jpegOf(f, PIC_EDGE, PIC_QUALITY);
  if ('why' in j) return j;
  const { blob, w, h } = j;
  const now = Date.now();
  const row: PicRow = { id: 'p' + uid(), blob, w, h, t: now, seen: now, own: owner() };
  if (asBytes) row.bytes = await blob.arrayBuffer();
  let kept = await picRowsWrite([storedForm(row)], []);
  if (!kept && !asBytes) {
    asBytes = true;
    row.bytes = await blob.arrayBuffer();
    kept = await picRowsWrite([storedForm(row)], []);
  }
  if (!kept) return { why: 'The photo could not be kept on this phone: storage is full or blocked.' };
  rows.set(row.id, row);
  await picsRefresh();
  return { id: row.id };
}

/* A picture is kept while anything that can come back names it: a session, the workout in progress, Recently deleted,
   and a workout set aside (kept 30 days, which stand still while another workout is open, so it can outlast the 45
   days a picture no one names is kept). */
/** Every picture the log names: the sessions', a workout in progress's, those in Recently deleted, and a set-aside workout's. */
function named(): Set<string> {
  const out = new Set<string>();
  const add = (v: unknown): void => {
    for (const x of arr(v) || []) if (typeof x === 'string' && isPicId(x)) out.add(x);
  };
  const sess = (s: unknown): void => {
    const r = rec(s);
    if (!r) return;
    add(r.pics);
    for (const b of arr(r.ex) || []) add(rec(b)?.pics);
  };
  for (const s of state.sessions) sess(s);
  if (state.draft) sess(state.draft);
  for (const t of state.trash) if (t.kind === 'session') sess(t.data);
  const parked = parkedRec();
  if (parked) sess(parked['draft']);
  return out;
}

/** Marks the pictures the log names as seen and its own, and drops its own it has not named for PIC_KEEP_DAYS (at start; the suites call it by the hook). */
export async function picsTidy(now = Date.now()): Promise<void> {
  if (!ready) return;
  const live = named();
  const me = owner();
  const seen: PicRow[] = [],
    gone: string[] = [];
  for (const r of rows.values()) {
    if (live.has(r.id)) {
      if (now - r.seen > DAY_MS || r.own !== me) seen.push({ ...r, seen: now, own: me });
    } else if (r.own === me && now - r.seen > PIC_KEEP_DAYS * DAY_MS) gone.push(r.id);
  }
  if (!seen.length && !gone.length) return;
  if (!(await picRowsWrite(seen.map(storedForm), gone))) return;
  for (const r of seen) rows.set(r.id, r);
  for (const id of gone) drop(id);
}

function drop(id: string): void {
  rows.delete(id);
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  urls.delete(id);
}

/** Whether any picture is kept on this phone. */
export const picsKept = (): boolean => rows.size > 0;
/** Drops every picture on this phone (Erase everything, and Sign Out where asked). */
export async function picsClear(): Promise<void> {
  const ids = [...rows.keys()];
  await picRowsWrite([], [], true);
  for (const id of ids) drop(id);
}
