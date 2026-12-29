/* The rest timer and the screen kept on. The timer is the page's (#timer),
   outside the screens: a card floating above the tabs, or the compact pill; the session
   screen starts it on a tick and stops it with the session. */

import { html, render } from 'lit-html';
import { clockOf, r1, PERCENT } from './util';
import { KEY, log, prefDel, prefGet, prefSet } from './storage';
import { state } from './store';
import { say, sayOnce } from './toast';

/** The timer's times, in milliseconds: the bar redrawn, a second, a tip waiting for the toast before it to go, and the first wait before it. */
const TIMER_MS = { tick: 250, second: 1000, tipFirst: 600, tipShow: 6000, lets: 350 } as const;
/** What +15 adds, in seconds. */
const ADD_S = 15;
/** The beep: two tones (G5 then C6), when each starts after the first, its gain at the peak, its rise, its fall and its length, in seconds, and the quiet a gain ramps from and to. */
const BEEP = { hz: [784, 1046], at: [0, 0.22], peak: 0.25, rise: 0.02, fall: 0.18, len: 0.2, quiet: 0.0001 } as const;
/** The vibration when the rest is over, in milliseconds: on, off, on. */
const BUZZ = [200, 100, 200] as const;

/** The rest timer: when it ends (an absolute time, so a hidden tab comes back right), the interval drawing it, whether it has sounded, its full length, what comes after it, and the lift it was started on. */
export const timer: {
  end: number;
  iv: ReturnType<typeof setInterval> | null;
  fired: boolean;
  total?: number;
  next?: string;
  /** The lift it was started on (its bid), so the words for what comes next follow the workout. */
  of?: string;
  /** The set it was started by (its rid), so taking that set back ends it; none for a rest started by hand. */
  row?: string;
} = {
  end: 0,
  iv: null,
  fired: false
};

declare global {
  interface Window {
    /** Safari's prefixed audio context, on older iPhones. */
    webkitAudioContext?: typeof AudioContext | undefined;
  }
}

/* navigator.vibrate does not exist on iOS Safari, so without a beep the timer
   would finish in total silence on an iPhone. The audio context is created on the tap that
   starts the timer, which is a user gesture, so the beep is allowed to play
   later. A backgrounded tab can still suppress it, which is why the bar also
   changes state and the elapsed time is computed from an absolute end stamp
   rather than counted down. */
let actx: AudioContext | null = null;
function beep(): void {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    if (!actx) actx = new C();
    if (actx.state === 'suspended') actx.resume();
    const ctx = actx;
    const t0 = ctx.currentTime;
    BEEP.at.forEach((off, i) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = BEEP.hz[i];
      g.gain.setValueAtTime(BEEP.quiet, t0 + off);
      g.gain.exponentialRampToValueAtTime(BEEP.peak, t0 + off + BEEP.rise);
      g.gain.exponentialRampToValueAtTime(BEEP.quiet, t0 + off + BEEP.fall);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0 + off);
      o.stop(t0 + off + BEEP.len);
    });
  } catch (e) {
    log('audio', e);
  }
}
/** Readies the rest timer's sound, on a tap (a browser plays sound only after one). */
export function primeAudio(): void {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    if (!actx) actx = new C();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) {
    log('audio', e);
  }
}
/* A locked phone suspends the page, so the timer cannot sound or vibrate
   until you unlock it. Said once per device, the first time a rest starts
   with the keep-awake setting off, at a calm moment (toast.ts noteOnce). */
function wakeTip(): void {
  if (state.settings.wakeLock) return;
  const k = KEY + '.tipWake';
  if (prefGet(k)) return;
  // Storage that refuses the mark would say it on every rest, so it is not said at all.
  if (!prefSet(k, '1')) return;
  // Marked said once read: not read (covered, or the rest over before a calm moment), or the app closed while it
  // waits, it is said at a later rest.
  prefDel(k);
  setTimeout(
    () =>
      sayOnce(
        'lockedScreen',
        seen => {
          if (seen) prefSet(k, '1');
        },
        resting
      ),
    TIMER_MS.tipFirst
  );
}
/** Whether a rest is counting down in an open session: what the locked-screen note is about. */
const resting = (): boolean => {
  const el = bar();
  return !!state.draft && !!el && !el.hidden && timer.end > Date.now();
};
/* The end time is kept on this device, so a phone that reloads a backgrounded
   tab mid-rest comes back to the same countdown. The rest's full length is
   kept beside it, so the bar along the top still empties from the right
   place after a reload. */
const TIMER_KEY = KEY + '.timer';
const bar = (): HTMLElement | null => document.getElementById('timer');
/** Keeps the rest's end, length and what comes next on this device while the timer shows, and forgets them once it is gone. */
function timerSave(): void {
  const el = bar();
  if (timer.end && el && !el.hidden) {
    if (
      !prefSet(TIMER_KEY, String(timer.end)) ||
      !prefSet(TIMER_KEY + 'Len', String(timer.total || 0)) ||
      !prefSet(TIMER_KEY + 'Next', timer.next || '') ||
      !prefSet(TIMER_KEY + 'Of', timer.of || '') ||
      !prefSet(TIMER_KEY + 'Row', timer.row || '')
    )
      log('timer', new Error('Storage refused the rest timer'));
  } else {
    prefDel(TIMER_KEY);
    prefDel(TIMER_KEY + 'Len');
    prefDel(TIMER_KEY + 'Next');
    prefDel(TIMER_KEY + 'Of');
    prefDel(TIMER_KEY + 'Row');
  }
}
/** Starts the rest timer for so many seconds, on the lift whose bid is given, naming what comes after it (restNext's words), and by the set whose rid is given. */
export function startTimer(sec: number, next?: string, of?: string, row?: string): void {
  wakeTip();
  timer.end = Date.now() + sec * TIMER_MS.second;
  timer.total = sec;
  timer.next = next || '';
  timer.of = of || '';
  timer.row = row || '';
  timer.fired = false;
  primeAudio();
  const el = bar();
  if (el?.hidden) {
    el.hidden = false;
    // Reps typed, then a button tapped: leaving the field ticks the set, and the bar comes up under the finger. It lets that tap through to the button it was made at.
    el.classList.add('new');
    setTimeout(() => el.classList.remove('new'), TIMER_MS.lets);
  }
  timerBuild();
  timerSave();
  if (!timer.iv) timer.iv = setInterval(tick, TIMER_MS.tick);
  tick();
}
/** Changes what the rest under way says comes next, as the workout changes under it. */
export function restSays(next: string): void {
  if (!resting() || timer.next === next) return;
  timer.next = next;
  timerSave();
  tick();
}
/** Brings back a rest that was running when the page was reloaded, while its session is open. */
export function timerResume(): void {
  const end = +(prefGet(TIMER_KEY) || 0) || 0;
  if (!state.draft || !(end > Date.now())) {
    prefDel(TIMER_KEY);
    return;
  }
  const len = +(prefGet(TIMER_KEY + 'Len') || 0) || 0;
  timer.end = end;
  timer.total = len > 0 ? len : Math.round((end - Date.now()) / TIMER_MS.second);
  timer.next = prefGet(TIMER_KEY + 'Next') || '';
  timer.of = prefGet(TIMER_KEY + 'Of') || '';
  timer.row = prefGet(TIMER_KEY + 'Row') || '';
  timer.fired = false;
  const el = bar();
  if (el) el.hidden = false;
  timerBuild();
  if (!timer.iv) timer.iv = setInterval(tick, TIMER_MS.tick);
  tick();
}
/* Screen wake lock, optional. A locked phone suspends the page and with it the
   rest alert, so keeping the screen on is the only way a web page can
   guarantee the beep. Unsupported or refused requests fail quietly. */
let wakeSentinel: WakeLockSentinel | null = null;
let wakeWarned = false;
/** Keeps the screen on during a session, where the setting asks and the browser allows it. */
export async function wakeOn(): Promise<void> {
  if (!state.settings.wakeLock || !state.draft || wakeSentinel) return;
  try {
    if (navigator.wakeLock && navigator.wakeLock.request) {
      const s = await navigator.wakeLock.request('screen');
      wakeSentinel = s;
      if (s.addEventListener)
        s.addEventListener('release', () => {
          wakeSentinel = null;
        });
    }
  } catch (e) {
    // Refused (a page in the background, a low battery): said once, and the session goes on.
    wakeSentinel = null;
    if (!wakeWarned) {
      wakeWarned = true;
      say('wakeRefused');
    }
  }
}
/** Lets the screen sleep again. */
export function wakeOff(): void {
  try {
    if (wakeSentinel) wakeSentinel.release();
  } catch (e) {
    // Already released.
  }
  wakeSentinel = null;
}
/** Stops the rest timer and hides its bar. */
export function stopTimer(): void {
  if (timer.iv) clearInterval(timer.iv);
  timer.iv = null;
  timer.fired = false;
  const el = bar();
  if (el) el.hidden = true;
  document.body.classList.remove('timer-on');
  timerSave();
}
/* The bar is built once per start (or when its style setting changes) and
   each tick only rewrites the time. Rebuilding its buttons four times a
   second made clicks land on a button that no longer existed and threw
   keyboard focus back to the page. */
function timerBuild(): void {
  const el = bar();
  if (!el) return;
  const compact = !!state.settings.timerCompact;
  if (el.dataset.mode === (compact ? 'c' : 'f') && el.firstChild) return;
  el.dataset.mode = compact ? 'c' : 'f';
  el.classList.toggle('compact', compact);
  render(
    compact
      ? html`<span class="tv" data-t="v"></span><button data-act="tAdd" aria-label="Add 15 seconds">+15</button><button data-act="tStop" aria-label="Dismiss timer">✕</button>`
      : html`<svg class="tdial" viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="18"></circle><circle class="trp" data-t="p" cx="22" cy="22" r="18" pathLength="100" transform="rotate(-90 22 22)"></circle></svg><span class="tcol"><span class="tv" data-t="v"></span><span class="tlb" data-t="l"></span></span><button class="tpill" data-act="tSub" aria-label="Take 15 seconds off">−15</button><button class="tpill" data-act="tAdd" aria-label="Add 15 seconds">+15</button><button class="tpill tskip" data-act="tStop" aria-label="Skip the rest">Skip</button>`,
    el
  );
}
/** Draws the rest's time left, and sounds once when it is over. */
export function tick(): void {
  const left = Math.max(0, Math.round((timer.end - Date.now()) / TIMER_MS.second));
  const el = bar();
  if (!el) return;
  timerBuild();
  document.body.classList.toggle('timer-on', !el.hidden);
  const v = el.querySelector('[data-t="v"]'),
    l = el.querySelector('[data-t="l"]');
  const txt = clockOf(left);
  if (v && el.dataset.mode === 'c') {
    const t = left ? txt : 'Go';
    if (v.textContent !== t) v.textContent = t;
    v.setAttribute('aria-label', left ? 'Rest remaining' : 'Rest done');
  } else if (v && l) {
    const t = left ? txt : 'Go';
    if (v.textContent !== t) v.textContent = t;
    // Once the rest is over the line says only that (V, 2026-11-04: no next set on the time-up card).
    const lt = left ? timer.next || 'Rest' : 'Rest done';
    if (l.textContent !== lt) l.textContent = lt;
  }
  el.classList.toggle('done', !left);
  // The full card's ring empties as the rest runs down; -15 shortens it, +15 lengthens it; done, it is full. The compact pill shows the time alone.
  const tot = Math.max(timer.total || 0, left, 1);
  const tp = Math.max(0, Math.min(1, left / tot));
  const ring = el.querySelector('[data-t="p"]');
  if (ring) ring.setAttribute('stroke-dasharray', `${left ? r1(tp * PERCENT) : PERCENT} ${PERCENT}`);
  if (!left) {
    if (timer.iv) clearInterval(timer.iv);
    timer.iv = null;
    if (!timer.fired) {
      timer.fired = true;
      if (state.settings.timerSound) {
        beep();
        try {
          if (navigator.vibrate) navigator.vibrate([...BUZZ]);
        } catch (e) {
          // Vibration is optional.
        }
      }
    }
  }
}
/** Takes 15 seconds off the rest; one taken to its end is done, as if it had run out. */
export function timerSub(): void {
  timer.end = Math.max(Date.now(), timer.end - ADD_S * TIMER_MS.second);
  timerSave();
  tick();
}
/* Once the rest is over, +15 counts from now (not from the old end, which
   left it at 0:00) and the alert is armed again. */
/** Adds 15 seconds to the rest. */
export function timerAdd(): void {
  const was = Math.max(0, (timer.end - Date.now()) / TIMER_MS.second);
  timer.total = was > 0 ? Math.max(timer.total || 0, was) + ADD_S : ADD_S;
  timer.end = Math.max(timer.end, Date.now()) + ADD_S * TIMER_MS.second;
  timer.fired = false;
  timerSave();
  if (!timer.iv) timer.iv = setInterval(tick, TIMER_MS.tick);
  tick();
}
/** Draws the rest timer again in its current style, when it is showing. */
export function timerRefresh(): void {
  const el = bar();
  if (el && !el.hidden) tick();
}

/* A bar bounds the room below only when it sits in the lower half of the
   screen: a rest drawn in the top bar, read by its top alone, would make the
   whole screen the bottom edge, so an exercise dragged during a rest would
   scroll the page, and on a phone with a notch a tick's effort strip would
   scroll up under the header. The rule holds wherever a bar is put. Both bars are
   position:fixed, whose offsetParent is always null, so getClientRects
   tells a shown bar from a hidden one. */
/** The top of the bars along the bottom of the screen (the tab bar and the rest timer), or the screen's bottom when none shows: what a dragged exercise and the effort strip stay above. */
export function bottomBarsTop(): number {
  const vh = window.innerHeight;
  let bot = vh;
  for (const id of ['tabs', 'timer']) {
    const el = document.getElementById(id);
    if (!el || el.hidden || !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (r.height && r.top > vh / 2) bot = Math.min(bot, r.top);
  }
  return bot;
}
