/* How the screens draw (ARCHITECTURE.md). lit-html, bundled into the page from its pinned package (no address to
   load, so offline and the Content Security Policy need nothing new), draws
   every tab into #view, and owns it: a moved screen is a template of the
   state and `ui`, updated in place on each draw, so its elements, the field
   being typed in and its focus stay. The parts every screen shares are here. */

import { CHART_WEEKS, HALF_YEAR_WEEKS, RANGES } from './charts';
import { html, nothing, render, noChange, svg } from 'lit-html';
import type { TemplateResult, AttributePart, ElementPart } from 'lit-html';
import { Directive, directive, PartType } from 'lit-html/directive.js';
import type { DirectiveResult, PartInfo } from 'lit-html/directive.js';
import { setCommittedValue } from 'lit-html/directive-helpers.js';
import { live } from 'lit-html/directives/live.js';
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js';
import { layoutOf, moreList, orderOf } from './layout';
import { estMin, min5 } from './format';
import { numIn, r1, today } from './util';
import { isOpen } from './folds';
import { state, ui } from './store';
import { trashShown } from './act';
import { marked } from './marks';
import { DIR_ICON, SEARCH_ICON } from './icons';

declare global {
  interface Window {
    /** Which of the page's two outside libraries loaded (03-body.html): the drag lists and the charts. */
    __libs?: { sortable: boolean; chart: boolean } | undefined;
    /** SortableJS, loaded by script tag: the copy a drag out of a list that copies (Plan's library) leaves in it, and the lists a moved screen makes (the session's exercises). */
    Sortable?:
      | {
          clone?: Element | null | undefined;
          create(el: Element, o: SortableOptions): { destroy(): void };
        }
      | undefined;
  }
}

/** The options a screen gives SortableJS for a list it drags: the workout's exercises, a tab's sections, and in Plan its days, a day's exercises and the library's; one it only drops into gives its group alone. */
interface SortableOptions {
  group?: { name: string; pull: boolean | 'clone'; put: boolean | string[] } | undefined;
  handle?: string | undefined;
  draggable?: string | undefined;
  /** A handle held this long before it drags, on a touch screen only, and how far a finger may drift meanwhile. */
  delay?: number | undefined;
  delayOnTouchOnly?: boolean | undefined;
  touchStartThreshold?: number | undefined;
  /** Whether the list's own order can be changed. */
  sort?: boolean | undefined;
  animation?: number | undefined;
  fallbackOnBody?: boolean | undefined;
  onStart?(e: { item: HTMLElement }): void;
  onEnd?(e: SortableEnd): void;
}
/** What SortableJS says when a drag ends: the element, the lists it left and reached, the copy a copying list keeps, and the places, among all children and among the draggable ones. */
export interface SortableEnd {
  item: HTMLElement;
  from: HTMLElement;
  to: HTMLElement;
  clone?: HTMLElement | null | undefined;
  oldIndex?: number | undefined;
  newIndex?: number | undefined;
  oldDraggableIndex?: number | null | undefined;
  newDraggableIndex?: number | null | undefined;
}

/** A field an input or change event comes from: what the screens' field handlers read (its value, checked, dataset). */
export type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** The field an event came from, or null when it came from anything else. */
export const fieldOf = (t: EventTarget | null): Field | null =>
  t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement ? t : null;

/** What a screen's template may hold where a part goes: a template, text, several of them, or nothing. */
export type Part = TemplateResult | DirectiveResult | string | number | typeof nothing | readonly Part[];

/* ---------- the host ---------- */

/* The day the screen was last drawn for. A phone keeps the app open
   overnight, and nothing draws it again when it comes back to the screen
   without an account, so the next morning Today would be yesterday's: its date
   line, the week bar, and Body's date, which a weigh-in typed at once would
   be saved on, over the evening's. */
let drawnFor = '';
/** Whether the screen was last drawn on an earlier day than today, as when the app is brought back the next morning. */
export function drawnBeforeToday(): boolean {
  return drawnFor !== '' && drawnFor !== today();
}
/* While lit-html is drawing a screen: a field it takes away fires its
   change and blur as if the lifter had left it, which must not tick a set or
   draw the screen again inside the draw. */
let inDraw = 0;
/** Whether a screen is being drawn this moment. */
export const drawing = (): boolean => inDraw > 0;
/** Draws a moved screen into the page's view, updating what is there in place, its titles fitted to their lines. */
export function drawScreen(view: HTMLElement, screen: TemplateResult): void {
  drawnFor = today();
  inDraw++;
  try {
    render(screen, view);
  } finally {
    inDraw--;
  }
  keepUnits(view);
  fitLines(view);
}

/* A number and its unit read as one: "185 lb" never ends a line at 185 with lb starting the next. The words are the
   screens' own, written with a plain space everywhere (the engine's sentences, labels, the suites that read them); the
   space a line could break at is made a no-break space where the text is drawn, in this one place, for every screen and
   sheet. A load, a distance or a time: lb, kg, km, mi, cm, min and sec after a digit. */
/** A digit, a plain space and a unit: the space to keep. */
const NUMBER_UNIT = /(\d) (lb|kg|km|mi|cm|min|sec)\b/g;
/* A number and its unit are often drawn as separate text (a value bound into a template beside the unit's word), so the
   text is read run by run: the text nodes side by side in one element, with nothing but lit's markers between them.
   Each space between a number and its unit in a run becomes a no-break space in the node that holds it; only text is
   changed, never a node, so lit's parts stay where they are. Text a field holds is never touched: a textarea's text is
   its value, read back as the lifter's own (a note, the backup text), so a space changed there would be saved. */
/** Joins each number to its unit with a no-break space in the text drawn inside `root`. */
export function keepUnits(root: Node): void {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n =>
      n.parentElement && n.parentElement.closest('textarea, [contenteditable]')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
  });
  let run: Text[] = [];
  const join = (): void => {
    const all = run.map(t => t.data).join('');
    if (all.length > 2 && / (lb|kg|km|mi|cm|min|sec)\b/.test(all))
      for (const m of all.matchAll(NUMBER_UNIT)) {
        let at = (m.index ?? 0) + 1;
        for (const t of run) {
          if (at < t.data.length) {
            t.data = t.data.slice(0, at) + '\u00a0' + t.data.slice(at + 1);
            break;
          }
          at -= t.data.length;
        }
      }
    run = [];
  };
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!(n instanceof Text)) continue;
    const last = run[run.length - 1];
    let next = last ? last.nextSibling : null;
    while (next && next.nodeType === Node.COMMENT_NODE) next = next.nextSibling;
    if (last && next !== n) join();
    run.push(n);
  }
  join();
}

/* A title marked data-fit (the lines it may take, two if no number is given) that runs past them at its size, or whose
   note's i wraps to a line of its own, is drawn a size smaller: for its lines step by step down to the smallest, for its
   i one size at most. A long name keeps to its lines, its i beside its last word where one size allows it, and a name
   that fits keeps the title's size. Its lines are the rows its words take as drawn, read again whenever the
   screen is drawn or its width changes. */
/** Rows closer than this are one line: the words of one line sit a pixel or two apart where an inline box starts. */
const LINE_SLOP_PX = 6;
/** The sizes a title steps down through, each a class: a size smaller, then smaller again, then the smallest. */
const FIT_STEPS = ['fit1', 'fit2', 'fit3'];
/** Fits each title marked data-fit inside `root` to its lines. */
export function fitLines(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-fit]')) {
    const most = Number(el.dataset.fit) || 2;
    const at = (n: number): void => {
      el.classList.remove(...FIT_STEPS);
      if (n) el.classList.add(FIT_STEPS[n - 1]);
    };
    // The size its lines need, down to the smallest.
    let need = 0;
    at(0);
    while (need < FIT_STEPS.length && linesOf(el) > most) at(++need);
    /* Its i, wrapped to a line of its own, may bring the name one size smaller to sit beside it, no more: past that
       the i keeps its own line, as drawn, rather than the name dropping far below the titles around it (45°
       Hyperextension at 375 px went from 24 px to 15). */
    if (need < FIT_STEPS.length && iAlone(el)) {
      at(need + 1);
      if (iAlone(el) || linesOf(el) > most) at(need);
    }
  }
}
/** The rows of text an element's words take as drawn. */
function linesOf(el: HTMLElement): number {
  return wordRows(el).tops.length;
}
/** The tops of the rows an element's words take as drawn, and the bottom of the lowest. */
function wordRows(el: HTMLElement): { tops: number[]; bottom: number } {
  const tops: number[] = [];
  let bottom = -Infinity;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    // A control beside the words (a note's i) is a box of its own, not a row of the title's words (iAlone).
    if (!(n.textContent || '').trim() || (n.parentElement && n.parentElement.closest('button'))) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    for (const x of Array.from(r.getClientRects()))
      if (x.width > 1) {
        bottom = Math.max(bottom, x.bottom);
        if (!tops.some(t => Math.abs(t - x.top) < LINE_SLOP_PX)) tops.push(x.top);
      }
  }
  return { tops, bottom };
}
/** Whether a control beside an element's words (a note's i) wrapped to a row of its own under them (45°
    Hyperextension's i alone under its name at 390 px). */
function iAlone(el: HTMLElement): boolean {
  const { tops, bottom } = wordRows(el);
  return (
    tops.length > 0 &&
    Array.from(el.querySelectorAll('button')).some(b => {
      const r = b.getBoundingClientRect();
      return r.width > 1 && r.top + r.height / 2 > bottom;
    })
  );
}
/* The suites read some parts as markup (tests/r44.js reads Plan's
   usual-range note): the part drawn into an
   element of its own, lit-html's markers taken out. */
/** A part as markup, for window.__ironlog. */
export function markupOf(part: Part): string {
  const box = document.createElement('div');
  render(part, box);
  const marks = document.createTreeWalker(box, NodeFilter.SHOW_COMMENT),
    out: Node[] = [];
  while (marks.nextNode()) out.push(marks.currentNode);
  for (const m of out) m.parentNode?.removeChild(m);
  return box.innerHTML;
}

/* The app's own fixed markup (icons.ts: the logo, the icons drawn in its
   sheets), written once in the source as markup, so it is drawn as such.
   Never anything from the log or typed by a lifter: those are text, which
   lit-html escapes. */
/** A piece of the app's own fixed markup, drawn. */
export function markup(fixed: string): Part {
  return unsafeHTML(fixed);
}

/* ---------- a field's value ---------- */

/* A field shows the value the log holds. While it is being typed in, the text
   under the lifter's fingers stays when it reads as the value saved ("152."
   for 152, a name with its spaces), and so does text typed and not yet
   confirmed (else a field saved only when left, as Settings' numbers, Plan's
   step and the Set up page's bodyweight are, loses a half-typed number
   whenever anything draws the page meanwhile, a sync taking in another phone's change, or the new
   day's draw, since the log still held the old value). Text the log saved as
   something else once confirmed (150 typed as a maximum of 100, confirmed
   with Enter) is replaced by what was saved at once, not left showing 150
   until the page draws again. The part is told its value is stale
   each time, as lit's `live` does, so a value typed over and left is put
   back even when the log still holds the value drawn last. */
const unconfirmed = new WeakSet<EventTarget>();
// Fields showing text the screen put there for the lifter to type over (a grey load, selected on a tap: workout.ts).
const shown = new WeakSet<EventTarget>();
/** Marks a field as showing text the screen put there to be typed over, kept through a draw while it is focused, or unmarks it. */
export function fieldShown(el: EventTarget, on: boolean): void {
  if (on) shown.add(el);
  else shown.delete(el);
}
// Notes a field typed in and not yet confirmed (the page's input events), or confirmed or left (its change and focusout).
function fieldTyped(e: Event): void {
  const t = e.target;
  if (!t) return;
  if (e.type === 'input') unconfirmed.add(t);
  else unconfirmed.delete(t);
}
/** Starts noting fields typed in, before the page's own handlers run (they are added after it), so a draw they cause keeps the text. Called once at start. */
export function viewStart(): void {
  document.addEventListener('input', fieldTyped);
  document.addEventListener('change', fieldTyped);
  document.addEventListener('focusout', fieldTyped);
}
class FieldValue extends Directive {
  constructor(info: PartInfo) {
    super(info);
    if (info.type !== PartType.PROPERTY) throw new Error('fieldValue is a .value binding');
  }
  render(v: string): string {
    return v;
  }
  override update(part: AttributePart, [v]: [string]): string | typeof noChange {
    const el = part.element;
    const now = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : null;
    if (now === v) return noChange;
    if (
      el === document.activeElement &&
      now != null &&
      (unconfirmed.has(el) || shown.has(el) || numIn(now) === numIn(v))
    )
      return noChange;
    setCommittedValue(part);
    return v;
  }
}
/** A field's `.value`: the log's value, never over the text of a field being typed in. */
export const fieldValue = directive(FieldValue);

/* ---------- a drag on a drawn screen ---------- */

/* Sortable moves the element being dragged among its neighbours. On a moved
   screen lit-html owns those nodes, so the element goes back where it was
   drawn before the screen draws the new order (or, when the page draws in the
   middle of the drag, a sync bringing another phone's change, the drag is
   dropped); left where the finger had it, it would sit outside what lit-html
   drew, and the next taps save its section several times. */
interface Home {
  el: Element;
  parent: Node;
  next: Node | null;
}
let home: Home | null = null;
/** How long a dragged list's items take to slide into place, in milliseconds. */
export const DRAG_MS = 150;
/** Notes where the element a drag picked up was drawn. */
export function dragStart(el: Element): void {
  home = el.parentNode ? { el, parent: el.parentNode, next: el.nextSibling } : null;
}
/** Puts the dragged element back where it was drawn, its drag marks taken off; whether a drag was under way. */
export function dragDrop(): boolean {
  const h = home;
  home = null;
  if (!h) return false;
  // A drag out of a list that copies (Plan's library) leaves Sortable's copy where the element was: it goes, and the element comes back.
  const copy = window.Sortable && window.Sortable.clone;
  if (copy && copy !== h.el && copy.parentNode) copy.remove();
  h.el.classList.remove('sortable-ghost', 'sortable-chosen', 'sortable-drag');
  if (h.el.parentNode !== h.parent || h.el.nextSibling !== h.next) {
    if (h.next && h.next.parentNode !== h.parent) h.parent.appendChild(h.el);
    else h.parent.insertBefore(h.el, h.next);
  }
  /* Sortable drops the first click after a drag, the one a mouse makes as it lets go. A finger makes none, so the
     lifter's next tap, anywhere, would be lost: this click, on the page itself and heard by nothing else, is dropped for it. */
  document.documentElement.dispatchEvent(new MouseEvent('click', { cancelable: true }));
  return true;
}

/* ---------- the shared parts ---------- */

/* One component for every foldable block on every tab, its fold as the lifter left it (folds.ts); every fold inside a
   section starts closed each visit. One ? button per explanation: the paragraph is in the page but
   hidden until tapped, so nothing has to be read twice and nothing has to be
   scrolled past; inside a section the explanation is its last line, How This Works, after what the section shows. */

/** "~82 min", flagged when it runs past the lifting budget in Settings. */
export function minPart(m: number): Part {
  const b = state.settings.timeBudget;
  const r = min5(m);
  // Over by the minutes shown (not 61 minutes shown as "~60 min, over your 60 min budget").
  return b && r > b ? html`<span class="overb">${estMin(r)}, over your ${b} min budget</span>` : estMin(r);
}

/** The ⠿ handle a row of a list moves by. */
export function grip(label: string): TemplateResult {
  return html`<span class="sgrip" role="button" tabindex="0" aria-label=${`Move ${label}: drag, or use the arrow keys`} title="Drag to move">⠿</span>`;
}

/** The i button that shows a tip on a tap. */
export function tipButton(text: string, label?: string): TemplateResult {
  return html`<button type="button" class="tipi" data-tip=${text} aria-label=${label || 'More'}>i</button>`;
}

/** "How This Works" with its explanation under it, on a page of its own. */
export const howLine = (key: string, text: Part): TemplateResult => html`${howLink(key)}${howText(key, text)}`;
/** A section's "How This Works" line, which shows its explanation. */
function howLink(key: string): TemplateResult {
  const on = ui.help.has(key);
  return html`<div class="sec-help"><button type="button" class="hlink" data-act="help" data-h=${key} aria-expanded=${live(String(on))} aria-controls=${`help-${key}`}><span class="hi" aria-hidden="true">i</span>How This Works</button></div>
`;
}

/** An explanation, hidden until its "How This Works" is tapped: words, or a part with the words it marks bold. */
function howText(key: string, text: Part): TemplateResult {
  return html`<p class="ht" id=${`help-${key}`} ?hidden=${live(!ui.help.has(key))}>${typeof text === 'string' ? marked(text) : text}</p>
`;
}

/** The title at the top of a tab: a kicker, the title, a line under it and its buttons (a lone ? sits at the top right). */
export function pageTitle(kick: string, title: string, meta: Part, actions?: Part, onlyHelp?: boolean): TemplateResult {
  return html`<div class=${onlyHelp ? 'ph q' : 'ph'}>
<div>${
    kick
      ? html`<p class="kick">${kick}</p>
`
      : nothing
  }
<h2>${title}</h2>
${
  meta
    ? html`<p class="meta">${meta}</p>
`
    : nothing
}</div>
${
  actions
    ? html`<div class="ph-a">${actions}</div>
`
    : nothing
}</div>
`;
}

/** The data a tap's action reads, by name as the element's dataset has it; one with no value is left off. */
type TapData = Readonly<Record<string, string | number | null | undefined>>;
/** Gives an element its tap: its action (`data-act`) and the data the action reads. */
class Tapped extends Directive {
  private had: string[] = [];
  constructor(info: PartInfo) {
    super(info);
    if (info.type !== PartType.ELEMENT) throw new Error('tap is given to an element');
  }
  render(_act: string, _data?: TapData): typeof noChange {
    return noChange;
  }
  override update(part: ElementPart, [act, data = {}]: [string, TapData?]): typeof noChange {
    const el = part.element;
    if (!(el instanceof HTMLElement)) return noChange;
    const want = Object.entries({ ...data, act }).filter(([, v]) => v != null && v !== '');
    for (const k of this.had) if (!want.some(([w]) => w === k)) delete el.dataset[k];
    for (const [k, v] of want) if (el.dataset[k] !== String(v)) el.dataset[k] = String(v);
    this.had = want.map(([k]) => k);
    return noChange;
  }
}
/** A tap on an element: its action and the data it reads (`<button ${tap('liftOpen', { ex })}>`). */
export const tap = directive(Tapped);

/** What a row of a list says and does: the line under its name, more behind its i, what stands at its right, whether it is the lifter's to press now, and its action with the data it reads. */
interface RowOpts {
  sub?: Part | undefined;
  tip?: string | undefined;
  value?: Part | undefined;
  off?: boolean | undefined;
  data?: TapData | undefined;
}
/** The left of a row: its name, the i that says more, and the line under it. */
export function rowHead(name: Part, o: Pick<RowOpts, 'sub' | 'tip'>): TemplateResult {
  return html`<span class="a"><b>${o.tip ? withTip(name, o.tip) : name}</b>${o.sub ? html`<span>${o.sub}</span>` : nothing}</span>`;
}
/** The mark of each way (dirMark): its shape, its class and its words. */
const DIR = {
  up: ['up3', 'Up'],
  down: ['dn3', 'Down'],
  flat: ['fl3', 'No gain'],
  open: ['op3', "Can't tell yet"]
} as const;
/** Which way something goes: a mark's name. */
export type Dir = keyof typeof DIR;
/* One mark for which way something goes, everywhere the app says it (V, 2026-12-28: symbols and colors over words): an
   arrow up in green, down in amber, a gray bar for no gain, and a gray dot where the app can't tell or has nothing to say.
   The shape says it without the color. `said`: the words beside it say it already, so a screen reader hears it once;
   `plain`: in the color of its line, where up or down is neither good nor bad (bodyweight). */
/** The mark of a way. */
export function dirMark(d: Dir, o: { said?: true; plain?: true } = {}): TemplateResult {
  const [cls, words] = DIR[d];
  return html`<span class=${`dir ${o.plain ? 'plain' : cls}`} role=${o.said ? nothing : 'img'} aria-label=${o.said ? nothing : words} aria-hidden=${o.said ? 'true' : nothing}>${unsafeHTML(DIR_ICON[d])}</span>`;
}
/** A name with its i, which stays on the line of the name's last word. */
function withTip(name: Part, tip: string): TemplateResult {
  if (typeof name !== 'string') return html`${name} ${tipButton(tip, 'More')}`;
  const cut = name.lastIndexOf(' ') + 1;
  return html`${name.slice(0, cut)}<span class="u-wsnw">${name.slice(cut)} ${tipButton(tip, 'About ' + name)}</span>`;
}
/** A row that opens something: its name with a line under it, a value at its right and an arrow. */
export function navRow(name: Part, act: string, o: Omit<RowOpts, 'tip'> = {}): TemplateResult {
  return html`<button type="button" class="nav" ?disabled=${!!o.off} ${tap(act, o.data)}>${rowHead(name, { sub: o.sub })}${o.value ? html`<span class="v">${o.value}</span>` : nothing}<i class="go"></i></button>`;
}
/** One of a few choices in a list of rows, each with a line under its name: the one in use has the tick. */
export function pickRow(
  name: string,
  on: boolean,
  act: string,
  o: Omit<RowOpts, 'value' | 'tip'> = {}
): TemplateResult {
  return html`<button type="button" class="nav" aria-pressed=${String(on)} ?disabled=${!!o.off} ${tap(act, o.data)}>${rowHead(name, { sub: o.sub })}${on ? html`<span class="v tick" aria-hidden="true">✓</span>` : nothing}</button>`;
}
/** A row that switches something on or off, with a line under its name. */
export function switchRow(name: string, on: boolean, act: string, o: Omit<RowOpts, 'value'> = {}): TemplateResult {
  return html`<div class="nav">${rowHead(name, o)}<button type="button" class=${on ? 'swt on' : 'swt'} role="switch" aria-checked=${String(on)} aria-label=${name} ?disabled=${!!o.off} ${tap(act, o.data)}></button></div>`;
}
/** One of a few choices, the one in use on: its name, and each choice's value and words. */
export function choiceRow(
  name: string,
  act: string,
  list: readonly (readonly [string, string])[],
  on: string,
  data: TapData = {},
  o: Pick<RowOpts, 'sub' | 'tip'> = {}
): TemplateResult {
  return html`<div class="stk">${rowHead(name, o)}<div class="seg" role="group" aria-label=${name}>${list.map(
    ([k, l]) =>
      html`<button type="button" class=${k === on ? 'chip on' : 'chip'} aria-pressed=${String(k === on)} ${tap(act, { ...data, v: k })}>${l}</button>`
  )}</div></div>`;
}
/** Rows on one surface, under a small heading where they have one. */
export function group(rows: Part, title?: string): TemplateResult {
  return html`${title ? html`<h4 class="gl">${title}</h4>` : nothing}<div class="gp">${rows}</div>`;
}
/** A line of a section: what it is, and its value at the right, a tap away from more where `act` is given. */
export function kv(name: Part, value: Part, act?: string, data?: TapData): TemplateResult {
  return act
    ? html`<button type="button" class="kv" ${tap(act, data)}><span>${name}</span><b>${value}</b><i class="go"></i></button>`
    : html`<p class="kv"><span>${name}</span><b>${value}</b></p>`;
}

/** A fold inside a section, its open state this visit's; `id` names it for a link that opens it. */
export function subsection(sk: string, title: string, body: Part, sub?: Part, id?: string): TemplateResult {
  return html`<details class="subsec" id=${id ?? nothing} data-sk=${sk} .open=${live(isOpen(sk, false))}><summary><span class="subsec-t">${title}</span><span class="sec-s">${sub ?? ''}</span><span class="chev" aria-hidden="true"></span></summary><div class="sec-b">${body}</div></details>`;
}

/** A section: its fold key, its key in its tab's order, its title, the line under it that answers it, a small picture at its right, its explanation (`help` alone gives the How this works line, the text placed in the body; with `helpBody`, the text follows the line), its body, whether it starts open, and its id. */
interface SecOpts {
  sk: string;
  key?: string | undefined;
  title: string;
  sub?: Part | undefined;
  viz?: Part | undefined;
  help?: string | undefined;
  helpBody?: string | undefined;
  body: Part;
  def?: boolean | undefined;
  id?: string | undefined;
  /** A body too long to draw while it is folded: drawn once it is opened (onToggle). */
  late?: boolean | undefined;
  /** It opens by itself when it has something to ask, so how it was left is not kept (folds.ts). */
  asks?: boolean | undefined;
}
/** One foldable section, the one component every tab's sections are drawn with. */
export function section(o: SecOpts): TemplateResult {
  return html`<details class="sec" data-sk=${o.sk} data-mkey=${o.key ?? nothing} id=${o.id ?? nothing} data-late=${o.late ? '' : nothing} data-def=${o.def ? '' : nothing} data-asks=${o.asks ? '' : nothing} .open=${live(isOpen(o.sk, o.def))}>
<summary><span class="sec-l"><span class="sec-t">${o.title}</span>${o.sub ? html`<span class="sec-s">${o.sub}</span>` : nothing}</span>${o.viz ? html`<span class="viz" aria-hidden="true">${o.viz}</span>` : nothing}<span class="chev" aria-hidden="true"></span></summary>
<div class="sec-b">${o.late && !isOpen(o.sk, o.def) ? nothing : o.body}${o.help ? howLink(o.help) : nothing}${o.help && o.helpBody ? howText(o.help, o.helpBody) : nothing}</div>
</details>
`;
}

/** A label's words with the tip beside them: the i button and the field named by the words alone, as the page's tip pass makes a label it finds (tipLabels). */
export function labelTip(id: string, words: string, tip: string): TemplateResult {
  return html`<span id=${id}>${words}</span> <button type="button" class="tipi" data-tip=${tip} aria-label=${'About ' + words}>i</button>`;
}

/* A tab whose movable sections have other elements between them (Today's
   line for workouts done before this app sits after Workout Preview):
   the sections take, in their saved order, the places sections hold in the
   code's order, and the elements between stay where they are; then the hidden sections go. */
/** A tab's parts in the order they show, the hidden ones gone, each [its section's key, or null for a part that does not move, the part]. */
export function placed(
  tab: string,
  parts: readonly (readonly [string | null, Part])[]
): (readonly [string | null, Part])[] {
  const by = new Map(parts.flatMap(([key, part]) => (key == null ? [] : [[key, part] as const]))),
    l = layoutOf(state.settings),
    order = orderOf(tab, l, [...by.keys()]);
  let k = 0;
  return parts.flatMap(([key, part]): (readonly [string | null, Part])[] => {
    if (key == null) return [[key, part] as const];
    const at = order[k++] ?? key;
    return l.hidden.includes(`${tab}:${at}`) ? [] : [[at, by.get(at) ?? nothing] as const];
  });
}
/** The same, the parts alone. */
export const slotted = (tab: string, parts: readonly (readonly [string | null, Part])[]): Part[] =>
  placed(tab, parts).map(([, part]) => part);

/** Whether a hidden section of History has something to show: cardio logged, or something recently deleted. */
const MORE_OFFER: Readonly<Record<string, () => boolean>> = {
  'history:cardio': () => state.cardio.length > 0,
  'history:trash': () => trashShown().length > 0
};

/** Whether a section is put away (Edit Sections). */
export const putAway = (tab: string, key: string): boolean => layoutOf(state.settings).hidden.includes(`${tab}:${key}`);

/* The foot of a tab: the hidden sections it can show, one tap each, and the
   page that orders and hides them. The chips say what they do ("+ Coach"), so they need
   no heading (V, 2026-11-03: the app read as text heavy). */
/** The foot of a tab: the hidden sections it can show, one tap each (with what the tab says of its own, `offer`), and Edit Sections. */
export function tabFoot(tab: string, offer?: Readonly<Record<string, () => boolean>>): TemplateResult {
  const list = moreList(tab, layoutOf(state.settings).hidden, offer ? { ...MORE_OFFER, ...offer } : MORE_OFFER);
  return html`<div class="moreline" id="moreLine">${
    list.length
      ? html`<div class="chips">${list.map(
          ([t, k, l]) =>
            html`<button type="button" class="chip add" data-act="secShow" data-k=${`${t}:${k}`}>+ ${l}</button>`
        )}</div>`
      : nothing
  }
<button type="button" class="linkbtn ml-c" data-act="secEdit" data-v=${tab}>Edit Sections</button></div>
`;
}

/* The progress gradient on a line chart: defined inside the chart's
   own drawing, across its width in its own units, so a flat line is drawn
   with it too (a gradient laid over a line's own box needs the box to have a
   height). Its stops take their colours from the stylesheet's tokens. */

/** The points of a small line chart `w` by `h`, `pad` from the top and bottom: the readings spread across, the lowest at the bottom, in the middle where they span less than `least`; one reading, or all equal, across the middle. */
export function sparkPoints(v: readonly number[], w: number, h: number, pad: number, least = 0): string {
  const low = Math.min(...v),
    high = Math.max(...v),
    short = Math.max(0, least - (high - low)) / 2,
    lo = low - short,
    hi = high + short;
  return v
    .map((y, i) => {
      const x = v.length > 1 ? (i / (v.length - 1)) * w : w / 2;
      const yy = h - pad - (hi > lo ? ((y - lo) / (hi - lo)) * (h - 2 * pad) : (h - 2 * pad) / 2);
      return `${r1(x)},${r1(yy)}`;
    })
    .join(' ');
}

/** A line chart's gradient, `id` unique on the page, spanning 0 to `w` of the chart's own units; the line strokes url(#id). */
export function holoLine(id: string, w: number): TemplateResult {
  return svg`<defs><linearGradient id=${id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2=${String(w)} y2="0"><stop class="hs1" offset="0"></stop><stop class="hs2" offset=".4"></stop><stop class="hs3" offset=".7"></stop><stop class="hs4" offset="1"></stop></linearGradient></defs>`;
}
/** The range a chart's chips have picked this visit, else its default. */
export function rangeKey(id: string, def?: string): string {
  const k = ui.rng[id];
  return RANGES.some(r => r[0] === k) && typeof k === 'string' ? k : def || 'base';
}
/** The range chips of a chart, shown only once the log is longer than its own first window of `base` weeks. */
export function rangeChips(id: string, weeks: number, base: number = CHART_WEEKS, def?: string): Part {
  if (weeks <= base) return nothing;
  const on = rangeKey(id, def),
    half: [string, string][] = weeks > HALF_YEAR_WEEKS && base < HALF_YEAR_WEEKS ? [['6m', '6 Months']] : [],
    opts: [string, string][] = [['base', `${base} Weeks`], ...half, ['all', 'All']];
  return html`<div class="chips rng" role="group" aria-label="Range">${opts.map(
    ([k, l]) =>
      html`<button type="button" class=${k === on ? 'chip on' : 'chip'} aria-pressed=${String(k === on)} ${tap('chartRange', { id, v: k })}>${l}</button>`
  )}</div>`;
}
/** What stands under a chart while the library that draws it isn't there yet. */
export const chartsLoading = (): Part =>
  window.__libs?.chart
    ? nothing
    : html`<p class="small muted">Charts are loading. Every number here works without them.</p>`;
/** A search field with the magnifier in it: the input is the caller's. */
export const searchBox = (input: TemplateResult): TemplateResult =>
  html`<label class="srch">${markup(SEARCH_ICON)}${input}</label>`;
