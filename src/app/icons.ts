/* The logo and the small icons drawn in markup. */

import { APP_NAME, WORDMARK } from './config';

/* The logo: an upright dumbbell that is also the I of Ironlog. Same
   numbers as scripts/icons.py, which draws the app icons. */
const MARK_SVG =
  '<svg class="mark" viewBox="-242 -378 484 756" aria-hidden="true" focusable="false"><rect class="mk-h" x="-30" y="-300" width="60" height="600" rx="14"/><rect class="mk-h" x="-80" y="-192" width="160" height="32" rx="12"/><rect class="mk-h" x="-80" y="160" width="160" height="32" rx="12"/><rect class="mk-p" x="-240" y="-376" width="480" height="92" rx="30"/><rect class="mk-p" x="-190" y="-270" width="380" height="66" rx="26"/><rect class="mk-p" x="-190" y="204" width="380" height="66" rx="26"/><rect class="mk-p" x="-240" y="284" width="480" height="92" rx="30"/></svg>';

/** The logo with the name beside it: the mark is the first letter, the rest is set as text. */
export const LOCKUP = `<span class="vh">${APP_NAME}</span>${MARK_SVG}<span class="rn" aria-hidden="true">${WORDMARK.strong}</span><span aria-hidden="true">${WORDMARK.light}</span>`;

/** A personal record: a cup, drawn on History's gold badge. */
export const PR_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/></svg>';

/** A page with lines: a lift's note. */
export const NOTE_ICON =
  '<svg class="nic" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4.6 3h10.8A1.6 1.6 0 0 1 17 4.6v7.2L11.8 17H4.6A1.6 1.6 0 0 1 3 15.4V4.6A1.6 1.6 0 0 1 4.6 3Z"/><path d="M11.8 17v-3.6a1.6 1.6 0 0 1 1.6-1.6H17M6.5 7h7M6.5 10.2h3.5"/></svg>';

/** A camera: the badge on the menu's profile photo, which picks one. */
export const CAMERA_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

/** The header's menu button: a person. */
export const MENU_ICON =
  '<svg class="mi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8.4" r="3.7"/><path d="M4.8 19.6c1.3-3.7 4.1-5.4 7.2-5.4s5.9 1.7 7.2 5.4"/></svg>';

/** The iPhone share symbol and the add-to-home-screen square, for the install steps. */
export const SHARE_ICON =
  '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
/** The magnifier of a search field. */
export const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/></svg>';
/** Add, on an iPhone's share sheet. */
export const ADD_ICON =
  '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';

/** Sunset Coast's sun setting behind two palms (V, 2026-11-21), drawn at the foot of Today's card under its text. One
    drawing for both palettes: its colours are the style's (--sun-sky-*, --sun-palm), and only that style draws it. Its ids
    are its own; Today has one start card at a time. */
export const SUN_ART =
  '<div class="sunart" aria-hidden="true"><svg viewBox="0 0 240 150" focusable="false"><defs><linearGradient id="sun-g" x1="0" y1="0" x2="0" y2=".5"><stop class="sk1" offset="0"/><stop class="sk2" offset=".5"/><stop class="sk3" offset="1"/></linearGradient><mask id="sun-m" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="150"><rect width="240" height="150" fill="#fff"/><rect y="104" width="240" height="3"/><rect y="114" width="240" height="4"/><rect y="125" width="240" height="5"/><rect y="137" width="240" height="6"/></mask><g id="sun-p"><path d="M18 150Q16 110 3 64L7 63Q22 108 26 150Z"/><path d="M5 63Q-16 58-33 78Q-14 66 5 66Z"/><path d="M5 63Q26 58 42 80Q24 67 5 66Z"/><path d="M5 63Q-12 44-26 46Q-8 52 5 66Z"/><path d="M5 63Q22 42 36 46Q19 52 5 66Z"/><path d="M5 64Q-26 66-40 96Q-20 74 5 67Z"/><path d="M5 64Q36 66 50 98Q30 74 5 67Z"/><path d="M5 63Q2 48 10 38Q9 52 7 64Z"/></g></defs><circle class="sun" cx="176" cy="150" r="66" fill="url(#sun-g)" mask="url(#sun-m)"/><g class="palms"><use href="#sun-p" transform="translate(196 0)"/><use href="#sun-p" transform="translate(42 46) scale(-.68 .68)"/></g></svg></div>';

/* Take a Break (V 2026-12-07: "a little downward triangle on it ... to denote a drop-down", and an icon and a
   colour for each kind of break so the choices differ at a glance). Stroked in the text's colour (.bi). */
/** A button that opens a sheet of choices: its small down triangle. */
export const DD_ICON =
  '<svg class="ddt" viewBox="0 0 10 6" aria-hidden="true" focusable="false"><path d="M0 0h10L5 6z"/></svg>';
/** Change: two arrows passing. */
export const SWAP_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>';
/** Take a Break: pause. */
export const PAUSE_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
/* The feather, the moon, the tick, the cross and the two chevrons below are drawn with Lucide's path data (ISC, with
   Feather's MIT for those Lucide took from it); its notice ships in LICENSES.txt (assets/licenses/lucide-icons.txt). */
/** A deload: a feather, lighter. */
export const DELOAD_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><path d="M16 8 2 22M17.5 15H9"/></svg>';
/** Rest: a moon. */
export const REST_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
/** An injury: a bandage. */
export const INJURY_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="1.5" y="8" width="21" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="M10 12h.01M14 12h.01M12 10h.01M12 14h.01"/></svg>';
/** A workout carried over to today: an arrow turning forward. */
export const CARRY_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 18v-5a5 5 0 0 1 5-5h11M16 4l4 4-4 4"/></svg>';
/** Time passed: a clock. */
export const CLOCK_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
/** An account: a person. */
export const PERSON_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8.4" r="3.7"/><path d="M4.8 19.6c1.3-3.7 4.1-5.4 7.2-5.4s5.9 1.7 7.2 5.4"/></svg>';
/** Something wrong: an exclamation mark in a circle. */
export const WARN_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5M12 16h.01"/></svg>';
/** Picking up where you left off: an arrow up and on. */
export const UP_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M8 7h9v9"/></svg>';
/** Done right: a tick. */
export const TICK_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';
/** Close or Not Now: a cross. */
export const X_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12"/></svg>';
/** Earlier and later weeks on the break calendar. */
export const PREV_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m15 18-6-6 6-6"/></svg>';
export const NEXT_ICON =
  '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6"/></svg>';
