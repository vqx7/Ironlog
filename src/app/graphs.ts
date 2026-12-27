/* Stats' charts: drawn with Chart.js after Stats is drawn,
   into the canvases its template leaves (chMuscle, chRadar, chEx, chVol,
   chBW), from the same readings the screen's numbers use, and taken down
   before every draw (killCharts). Moved from src/22-plan-stats.js with Stats,
   with the chart windows Stats and its charts share. Chart.js is loaded by
   the page (03-body.html); without it nothing is drawn and every number on
   the page still reads, as Stats says. */

import { MK, noE1 } from './library';
import { RANGES, firstDate, rangeWeeks, weeksSpan, CHART_WEEKS } from './charts';
import { fmtDate } from './format';
import { loadNote } from './loads';
import { addDays, daysBetween, r1, today, WEEK_DAYS, PERCENT } from './util';
import { log } from './storage';
import { appU, bodyU, weekWord, EX, IDX, liftU, regionBalance, toDApp, targetNow, toDBody, weekStart } from './live';
import type { Idx } from './model';
import { state, ui } from './store';
import { chartReads, fmtDateLong, fmtE, regionSrc, setShort } from './display';

/** How Stats' charts are drawn (Chart.js settings, set by eye): the legend's
    boxes and gap, the most ticks on each axis, about how many ticks a day
    axis gets, the least gap between two axis labels, the radar's legend box,
    ring step and least reach, the fonts, the room around a ring label and the
    places along a side it tries (from the middle out), the tooltip, bars,
    lines and points, the dashes of a target band, the radar's minimum and the
    RIR line, the room over the tallest bar and the step its scale rounds to,
    and the days a lift's chart and the bodyweight chart show at least. */
const CS = {
  legendBox: 10,
  legendGap: 12,
  xTicks: 7,
  yTicks: 6,
  dayTicks: 6,
  radarLegendBox: 12,
  radarStep: 50,
  radarMin: 150,
  /* The radar is drawn up to 200%: a minimum brought down to 2 sets read 8 sets as 400%, and the ring and every
     other spoke shrank to a quarter. The real share is in the table and the tooltip. */
  radarMax: 200,
  radarPoint: 3,
  font: 11,
  tickFont: 10,
  tickPad: 2,
  tickGap: 6,
  ringLabelAt: [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8],
  tipPad: 9,
  tipRadius: 8,
  barRadius: 4,
  lineWidth: 2.5,
  hoverRadius: 6,
  prRadius: 5.5,
  pointRadius: 2.5,
  bandDash: [3, 3],
  minDash: [5, 4],
  rirDash: [2, 3],
  rirWidth: 1.5,
  tension: 0.3,
  yHead: 1.1,
  yRound: 5,
  exDays: 42,
  bwDays: 28,
  /* A break week's stripes: the tile in CSS pixels, the line a fraction of it, and the fill under the stripes (a hex
     alpha, about 18%); a session left out of a trend: its hollow point, its colour's alpha (about 55%). */
  stripe: 10,
  stripeLine: 4.5,
  stripeFill: '2e',
  outAlpha: '8c',
  // Under a faded bar's stripes, about 8%.
  stripeFaded: '14'
};
import { RIR_CALL_TOP } from './formulas';

/* ---------- chart windows ----------
   Charts start where your data starts, not eight weeks back whatever you
   had logged, which would sit a new log on a row of empty weeks. The first
   logged week is the left edge; while there is less
   than a full window of data, the weeks ahead fill the rest, empty and
   marked as upcoming, and each new week lands in the next slot. Once there
   is more history than the window, it follows the current week, and the
   range chips (8 weeks, 6 months, all) bring the past back into view.
   Line charts (a lift's strength, bodyweight) use real dates on the x axis,
   so gaps between sessions look like gaps, and they leave room ahead in
   the same way until the data fills it. */

/** The range a chart's chips have picked this visit, else its default. */
export function rangeKey(id: string, def?: string): string {
  const k = ui.rng[id];
  return RANGES.some(r => r[0] === k) && typeof k === 'string' ? k : def || 'base';
}
/** A weekly chart's weeks, oldest first, each marked when it is still ahead. */
function weekWindow(first: string | null, id: string, base?: number): { wk: string; fut: boolean }[] {
  const b = base || CHART_WEEKS;
  const cur = weekStart(today());
  if (!first) return [];
  const fw = weekStart(first);
  const n = weeksSpan(first, weekStart);
  if (n <= b)
    return Array.from({ length: b }, (_, k) => {
      const wk = addDays(fw, WEEK_DAYS * k);
      return { wk, fut: wk > cur };
    });
  const span = Math.min(n, Math.max(b, rangeWeeks(rangeKey(id), b)));
  return Array.from({ length: span }, (_, k) => ({ wk: addDays(cur, -WEEK_DAYS * (span - 1 - k)), fut: false }));
}
/* Linear date axis: day numbers from a base date, labelled as dates. The
   window follows the same rule as the weekly one, and minSpan days of room
   stay ahead of the first point until the data fills them. */
function dayWindow(
  base: string,
  lastDay: number,
  id: string,
  minSpan: number,
  def?: string
): { min: number; max: number } {
  const todayN = daysBetween(base, today());
  let right = Math.max(lastDay, todayN);
  const w = rangeWeeks(rangeKey(id, def), CHART_WEEKS);
  const left = w === Infinity ? 0 : Math.max(0, right - w * WEEK_DAYS + 1);
  if (right - left < minSpan) right = left + minSpan;
  return { min: left, max: right };
}

/* ---------- Chart.js, as the page uses it ---------- */

/** A chart's tick, as Chart.js hands a tick's colour function. */
interface TickCtx {
  tick?: { value: number } | undefined;
  index: number;
}
/** An axis's ticks. */
interface Ticks {
  display?: boolean | undefined;
  color?: string | ((c: TickCtx) => string) | undefined;
  maxRotation?: number | undefined;
  autoSkip?: boolean | undefined;
  autoSkipPadding?: number | undefined;
  maxTicksLimit?: number | undefined;
  font?: { size: number } | undefined;
  stepSize?: number | undefined;
  includeBounds?: boolean | undefined;
  callback?: ((v: number) => string) | undefined;
  showLabelBackdrop?: boolean | undefined;
  backdropColor?: string | undefined;
  backdropPadding?: number | undefined;
  z?: number | undefined;
}
/** An axis. */
interface Axis {
  type?: string | undefined;
  min?: number | undefined;
  max?: number | undefined;
  stacked?: boolean | undefined;
  display?: boolean | undefined;
  position?: string | undefined;
  ticks?: Ticks | undefined;
  grid?: { display?: boolean; color?: string; drawOnChartArea?: boolean } | undefined;
  border?: { color?: string; display?: boolean } | undefined;
  title?: { display: boolean; text: string; color: string } | undefined;
}
/** A tooltip's line, as Chart.js hands it to a callback. */
interface TipItem {
  dataIndex: number;
  datasetIndex: number;
  raw: unknown;
  parsed: { x: number };
  formattedValue: string;
  dataset: { label?: string; real?: readonly number[] };
}
/** A tooltip's callbacks and filter. */
interface Tooltip {
  filter?: (it: TipItem) => boolean;
  callbacks?: {
    title?: (its: TipItem[]) => string;
    label?: (it: TipItem) => string;
    afterLabel?: (it: TipItem) => string;
    footer?: (its: TipItem[]) => string;
  };
}
/** The options of a line or bar chart. */
interface Opts {
  responsive: boolean;
  maintainAspectRatio: boolean;
  animation: boolean;
  interaction: { mode: string; intersect: boolean; axis?: string };
  plugins: {
    legend: {
      position?: string;
      labels: {
        color: string;
        boxWidth: number;
        boxHeight?: number;
        padding?: number;
        filter?: (it: { text: string }) => boolean;
      };
    };
    tooltip?: Tooltip;
  };
  scales: { x: Axis; y: Axis; y1?: Axis };
  datasets?: { line: { clip: number } };
}
/** A chart made. */
interface ChartObj {
  destroy(): void;
}
/** What a chart's settings hold: its kind, its data, its options and any plugin of its own. */
interface ChartCfg {
  type: string;
  data: unknown;
  options: unknown;
  plugins?: readonly RadarPlugin[] | undefined;
}
/** The radar's scale, as the plugin that writes its ring labels reads it. */
interface RadarScale {
  ticks: readonly { value: number; label: string }[];
  getDistanceFromCenterForValue(v: number): number;
  getPointPosition(index: number, distance: number): { x: number; y: number };
}
/** A radar chart, as a plugin hook is handed it. */
interface RadarDrawn {
  ctx: CanvasRenderingContext2D;
  scales: { r?: RadarScale | undefined };
  data: { datasets: readonly unknown[] };
  isDatasetVisible(i: number): boolean;
  getDatasetMeta(i: number): { data: readonly { x: number; y: number; options?: { radius?: number } }[] };
}
/** A plugin of the radar's own (Chart.js calls its hook once the datasets are drawn). */
interface RadarPlugin {
  id: string;
  afterDatasetsDraw(chart: RadarDrawn): void;
}
/** Chart.js's constructor and the defaults the page sets. */
interface ChartLib {
  new (el: HTMLCanvasElement, cfg: ChartCfg): ChartObj;
  /** The chart drawn in a canvas, if any. */
  getChart(el: HTMLCanvasElement): { resize(): void } | undefined;
  defaults: {
    font: { family: string; size: number };
    color: string;
    plugins: {
      tooltip: {
        backgroundColor: string;
        titleColor: string;
        bodyColor: string;
        padding: number;
        cornerRadius: number;
        displayColors: boolean;
        titleFont: { weight: string };
      };
    };
    elements: {
      bar: { borderRadius: number; borderSkipped: boolean };
      line: { borderWidth: number };
      point: { hoverRadius: number };
    };
  };
}
declare global {
  interface Window {
    /** Chart.js, when the page could load it. */
    Chart?: ChartLib | undefined;
  }
}

const charts: ChartObj[] = [];
/* A chart created inside a closed <details> has no size; it is given one
   when the fold opens. */
/** Sizes the charts inside a fold just opened. */
export function chartsResize(el: Element): void {
  const C = window.Chart;
  if (!C) return;
  el.querySelectorAll('canvas').forEach(cv => {
    const ch = C.getChart(cv);
    if (ch)
      try {
        ch.resize();
      } catch (err) {
        // The chart is gone.
      }
  });
}
/** Takes down every chart drawn, before the page draws again. */
export function killCharts(): void {
  while (charts.length) {
    const c = charts.pop();
    try {
      if (c) c.destroy();
    } catch (e) {
      // The chart's canvas was already gone with the screen: nothing to take down.
    }
  }
}

function cssv(n: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(n).trim();
}
function baseOpts(): Opts {
  const ink = cssv('--muted'),
    line = cssv('--line');
  // Vertical gridlines removed and the y axis line dropped: the data carries the
  // chart, not the frame. Legend sits under the plot so it never squeezes it.
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    /* A dot on the first or last day, or at the top of the scale, is drawn whole: Chart.js cuts a line chart at its
       plot's edge, which halved the first weigh-in's dot and a lift's first session (seen 2026-11-02). The room it
       may take is the largest a dot gets, inside the gap the axis leaves before its labels. */
    datasets: { line: { clip: CS.hoverRadius } },
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: ink, boxWidth: CS.legendBox, boxHeight: CS.legendBox, padding: CS.legendGap }
      }
    },
    scales: {
      x: {
        ticks: { color: ink, maxRotation: 0, autoSkip: true, maxTicksLimit: CS.xTicks },
        grid: { display: false },
        border: { color: line }
      },
      y: { ticks: { color: ink, maxTicksLimit: CS.yTicks }, grid: { color: line + '99' }, border: { display: false } }
    }
  };
}
function dayAxis(base: string, win: { min: number; max: number }): Axis {
  const span = win.max - win.min;
  // Whole weeks a tick, about CS.dayTicks of them.
  const step = Math.max(WEEK_DAYS, Math.ceil(span / CS.dayTicks / WEEK_DAYS) * WEEK_DAYS);
  return {
    type: 'linear',
    min: win.min,
    max: win.max,
    ticks: {
      stepSize: step,
      includeBounds: false,
      maxRotation: 0,
      // A label that would run into the one beside it is left out (a net: whole weeks rarely crowd).
      autoSkip: true,
      autoSkipPadding: CS.tickGap,
      callback: v => fmtDate(addDays(base, Math.round(v)))
    }
  };
}
function mkChart(id: string, cfg: ChartCfg): void {
  const c = document.getElementById(id);
  const C = window.Chart;
  if (!(c instanceof HTMLCanvasElement) || !C) return;
  try {
    charts.push(new C(c, cfg));
  } catch (e) {
    log('chart', e);
  }
}
/* Radar uses a polar scale (r), not x/y, so it needs its own options rather
   than baseOpts(). */
function radarOpts(max: number): unknown {
  const ink = cssv('--muted'),
    line = cssv('--line');
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { labels: { color: ink, boxWidth: CS.radarLegendBox } },
      tooltip: {
        callbacks: {
          label: (it: TipItem) =>
            `${it.dataset.label}: ${it.dataset.real ? it.dataset.real[it.dataIndex] : it.formattedValue}%`
        }
      }
    },
    scales: {
      r: {
        min: 0,
        max,
        beginAtZero: true,
        // The ring labels are written by ringLabels (below), not by Chart.js, which puts them on the first spoke.
        ticks: { stepSize: CS.radarStep, display: false },
        grid: { color: line },
        angleLines: { color: line },
        pointLabels: { color: ink, font: { size: typePx(CS.font) } }
      }
    }
  };
}

/** A box on the canvas: left, top, right and bottom. */
interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}
/** Whether the segment from (x1, y1) to (x2, y2) passes through the box (Liang and Barsky's clipping test). */
function segHits(x1: number, y1: number, x2: number, y2: number, q: Box): boolean {
  const dx = x2 - x1,
    dy = y2 - y1;
  let lo = 0,
    hi = 1;
  const edges: [number, number][] = [
    [-dx, x1 - q.l],
    [dx, q.r - x1],
    [-dy, y1 - q.t],
    [dy, q.b - y1]
  ];
  for (const [p, d] of edges) {
    if (p === 0) {
      if (d < 0) return false;
      continue;
    }
    const k = d / p;
    if (p < 0) lo = Math.max(lo, k);
    else hi = Math.min(hi, k);
    if (lo > hi) return false;
  }
  return true;
}
/** Whether a circle at (x, y) of radius r touches the box. */
function dotHits(x: number, y: number, r: number, q: Box): boolean {
  const nx = Math.max(q.l, Math.min(x, q.r)),
    ny = Math.max(q.t, Math.min(y, q.b));
  return Math.hypot(x - nx, y - ny) < r;
}
/** Writes the radar's ring labels (50, 100, 150) where they touch nothing drawn. Chart.js writes them on the first spoke
    (Chest), over any dot that lands near a ring (V, 2026-11-02, a photo of Chest at 50% under its "50"). Each
    label goes just inside its ring, on one side between two spokes, clear of the ring's own line, and where it
    meets no dot and no line of either dataset: in the middle of the side, else as near the middle as is clear.
    The labels share the side that places the most of them, Chest's first side when it places them all. A label
    with no clear place on that side is left out, its ring still drawn and the others named. */
function ringLabels(): RadarPlugin {
  return {
    id: 'ringLabels',
    afterDatasetsDraw: chart => {
      const sc = chart.scales.r;
      if (!sc) return;
      const g = chart.ctx;
      const size = typePx(CS.tickFont);
      g.save();
      g.font = `${size}px ${window.Chart?.defaults.font.family ?? 'sans-serif'}`;
      // What is drawn: each shown dataset's dots (the Minimum ring's have no size) and the closed line through them.
      const drawn = chart.data.datasets
        .map((_, i) => i)
        .filter(i => chart.isDatasetVisible(i))
        .map(i => chart.getDatasetMeta(i).data.map(p => ({ x: p.x, y: p.y, r: p.options?.radius ?? 0 })));
      const n = drawn[0]?.length ?? 0;
      const o = sc.getPointPosition(0, 0);
      // Whether a box meets a dot or a line of what is drawn.
      const meets = (q: Box): boolean =>
        drawn.some(pts =>
          pts.some((p, i) => {
            const nx = pts[(i + 1) % pts.length] ?? p;
            return (p.r > 0 && dotHits(p.x, p.y, p.r + CS.tickPad, q)) || segHits(p.x, p.y, nx.x, nx.y, q);
          })
        );
      /* Where a label for the ring at value v goes on side k, at fraction f of the way along it, as the point and the
         box its text fills with room around it: in from the side by as far as the box reaches toward it, so the
         ring's own line never touches the digits. */
      const spot = (label: string, v: number, k: number, f: number): { x: number; y: number; q: Box } => {
        const d = sc.getDistanceFromCenterForValue(v);
        const a = sc.getPointPosition(k, d);
        const b = sc.getPointPosition((k + 1) % n, d);
        const mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2;
        const len = Math.hypot(mx - o.x, my - o.y) || 1;
        const ux = (mx - o.x) / len,
          uy = (my - o.y) / len;
        const hw = g.measureText(label).width / 2 + CS.tickPad,
          hh = size / 2 + CS.tickPad;
        const inset = hw * Math.abs(ux) + hh * Math.abs(uy);
        const x = a.x + (b.x - a.x) * f - ux * inset,
          y = a.y + (b.y - a.y) * f - uy * inset;
        return { x, y, q: { l: x - hw, t: y - hh, r: x + hw, b: y + hh } };
      };
      const ticks = sc.ticks.filter(t => t.value > 0);
      // Each label at the first clear place along side k, from the middle out, or nowhere.
      const placed = (k: number): ({ x: number; y: number } | null)[] =>
        ticks.map(t => {
          for (const f of CS.ringLabelAt) {
            const sp = spot(t.label, t.value, k, f);
            if (!meets(sp.q)) return sp;
          }
          return null;
        });
      // The side that places the most labels clear, the first from Chest's on a tie.
      let best = placed(0);
      for (let k = 1; k < n && best.some(p => !p); k++) {
        const here = placed(k);
        if (here.filter(Boolean).length > best.filter(Boolean).length) best = here;
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = cssv('--muted');
      best.forEach((p, i) => {
        const t = ticks[i];
        if (p && t) g.fillText(t.label, p.x, p.y);
      });
      g.restore();
    }
  };
}

/** The colours the charts share, read from the style sheet once a draw. */
interface Pal {
  blue: string;
  green: string;
  muted: string;
  yellow: string;
}

/* Weekly bar charts share one x axis: the window from weekWindow(), weeks
   ahead drawn empty with a fainter label. */
function weekAxis(win: readonly { wk: string; fut: boolean }[], o: Opts): string[] {
  const cur = weekStart(today());

  const ink = cssv('--muted');
  const faded = ink + '80';
  /* Up to CHART_WEEKS weeks every week is named, the month only on the first and where it changes, so the labels
     between are a day's number and all fit side by side on a 320 px phone (not "Oct 26This wk"). Past
     that, about CS.xTicks are named, each with its month, and Chart.js leaves out any that would run into the next. */
  const many = win.length > CHART_WEEKS;
  o.scales.x.ticks = {
    ...o.scales.x.ticks,
    autoSkip: many,
    autoSkipPadding: CS.tickGap,
    maxTicksLimit: many ? CS.xTicks : undefined,
    font: { size: typePx(CS.tickFont) },
    color: c => {
      const w = win[c.tick ? c.tick.value : c.index];
      return w && w.fut ? faded : ink;
    }
  };
  // A week's date (yyyy-mm-dd) as its month and its day of the month.
  const ym = (d: string): string => d.split('-').slice(0, 2).join('-');
  const dom = (d: string): string => String(+(d.split('-')[2] ?? ''));
  return win.map((w, i) => {
    if (w.wk === cur) return 'This wk';
    const prev = win[i - 1];
    return !many && prev && ym(prev.wk) === ym(w.wk) ? dom(w.wk) : fmtDate(w.wk);
  });
}

/** A size of text on a canvas at the phone's text size, as the style sheet's --t makes every other. */
function typePx(size: number): number {
  return size * (parseFloat(cssv('--t')) || 1);
}
/** Chart.js's defaults as the page draws them: its font, the muted ink, and the tooltip in the page's colours. */
function chartDefaults(C: ChartLib, muted: string): void {
  try {
    const D = C.defaults;
    D.font.family = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
    D.font.size = typePx(CS.font);
    D.color = muted;
    const tt = D.plugins.tooltip;
    tt.backgroundColor = cssv('--ink');
    tt.titleColor = cssv('--surface');
    tt.bodyColor = cssv('--surface');
    tt.padding = CS.tipPad;
    tt.cornerRadius = CS.tipRadius;
    tt.displayColors = false;
    tt.titleFont = { weight: '600' };
    D.elements.bar.borderRadius = CS.barRadius;
    D.elements.bar.borderSkipped = false;
    D.elements.line.borderWidth = CS.lineWidth;
    D.elements.point.hoverRadius = CS.hoverRadius;
  } catch (e) {
    log('chart', e);
  }
}

/** The weekly hard sets of the muscle picked on Stats, with its target band. */
/* A week a break or a lighter week holds (V, 2026-12-07: what was marked as a deload or rest "can be a different
   looking" bar, still counted): striped in its own colour and named under its date. Read as the weekly averages read
   it, from the one reading of a week (weekWord): a lighter week, a deload, a week eased by a rest day or a workout skipped. */
/** A bar's fill striped in its colour (#rrggbb, with an alpha for a faded bar), for a week a break holds (above). */
function stripes(col: string, alpha = ''): CanvasPattern | string {
  const r = window.devicePixelRatio || 1;
  const n = CS.stripe * r;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const x = cv.getContext('2d');
  const fill = col + (alpha ? CS.stripeFaded : CS.stripeFill);
  if (!x) return fill;
  x.fillStyle = fill;
  x.fillRect(0, 0, n, n);
  x.strokeStyle = col + alpha;
  x.lineWidth = n / CS.stripeLine;
  x.beginPath();
  for (const o of [-n, 0, n]) {
    x.moveTo(o, n);
    x.lineTo(o + n, 0);
  }
  x.stroke();
  const p = x.createPattern(cv, 'repeat');
  if (!p) return fill;
  p.setTransform(new DOMMatrix().scale(1 / r));
  return p;
}
/** The x labels of a weekly chart with each break week's word under its date, and which weeks those are. */
function breakAxis(
  win: readonly { wk: string; fut: boolean }[],
  labels: readonly string[]
): { labels: (string | string[])[]; off: boolean[] } {
  const words = win.map(w => (w.fut ? null : weekWord(w.wk)));
  return { labels: labels.map((l, i) => (words[i] ? [l, words[i] || ''] : l)), off: words.map(Boolean) };
}

function muscleChart(I: Idx, sFirst: string | null, { blue, green }: Pal): void {
  const win = weekWindow(sFirst, 'muscle', CHART_WEEKS);
  const m = MK.find(x => x === ui.dashMuscle);
  if (win.length && m) {
    const confV: (number | null)[] = [],
      assumV: (number | null)[] = [];
    for (const w of win) {
      if (w.fut) {
        confV.push(null);
        assumV.push(null);
        continue;
      }
      const tot = (I.weekSets[w.wk] || {})[m] || 0;
      const c = Math.min((I.weekConf[w.wk] || {})[m] || 0, tot);
      confV.push(r1(c));
      assumV.push(r1(tot - c));
    }
    const goal = targetNow(m);
    // The band lines sit on a second, hidden axis so that turning on stacking
    // for the bars cannot stack them on top of each other. Both axes are pinned
    // to the same explicit range so the lines land where they should.
    const yMax =
      Math.ceil(
        (Math.max((goal?.hi ?? 0) + 2, ...confV.map((v, i) => (v || 0) + (assumV[i] || 0))) * CS.yHead) / CS.yRound
      ) * CS.yRound;
    const mOpts = baseOpts();
    mOpts.scales.x.stacked = true;
    mOpts.scales.y.stacked = true;
    mOpts.scales.y.min = 0;
    mOpts.scales.y.max = yMax;
    mOpts.scales.y1 = {
      display: false,
      stacked: false,
      min: 0,
      max: yMax,
      position: 'right',
      grid: { drawOnChartArea: false }
    };
    mOpts.plugins.legend.labels.filter = it => it.text !== '_bandLo';
    mOpts.plugins.tooltip = {
      filter: it => !(win[it.dataIndex] || { fut: false }).fut || it.datasetIndex > 1,
      callbacks: {
        title: its => {
          const w = its[0] ? win[its[0].dataIndex] : undefined;
          return w ? `Week of ${fmtDate(w.wk)}${w.fut ? ' (ahead)' : ''}` : '';
        }
      }
    };
    const labels = weekAxis(win, mOpts);
    const ax = breakAxis(win, labels);
    mkChart('chMuscle', {
      type: 'bar',
      data: {
        labels: ax.labels,
        datasets: [
          {
            label: state.settings.rirMode === 'off' ? 'Hard Sets' : 'RIR Logged',
            data: confV,
            backgroundColor: ax.off.map(o => (o ? stripes(blue) : blue)),
            yAxisID: 'y'
          },
          {
            label: 'Assumed Hard',
            data: assumV,
            backgroundColor: ax.off.map(o => (o ? stripes(blue, '55') : blue + '55')),
            yAxisID: 'y'
          },
          // No target lines for a muscle with no target.
          ...(!goal
            ? []
            : [
                {
                  type: 'line',
                  label: '_bandLo',
                  data: labels.map(() => goal.lo),
                  borderColor: green + 'aa',
                  borderWidth: 1,
                  borderDash: CS.bandDash,
                  pointRadius: 0,
                  yAxisID: 'y1',
                  fill: false
                },
                {
                  type: 'line',
                  label: `Target ${goal.lo} to ${goal.hi}`,
                  data: labels.map(() => goal.hi),
                  borderColor: green + 'aa',
                  borderWidth: 1,
                  borderDash: CS.bandDash,
                  backgroundColor: green + '22',
                  pointRadius: 0,
                  yAxisID: 'y1',
                  fill: '-1'
                }
              ])
        ]
      },
      options: mOpts
    });
  }
}

/** The balance radar, built from the one window every weekly average on Stats reads (regionSrc). */
function radarChart({ blue, green }: Pal): void {
  const regs = regionBalance(regionSrc().src);
  // Drawn up to CS.radarMax, the real share in the table and the tooltip.
  const rMax = Math.min(
    CS.radarMax,
    Math.max(CS.radarMin, Math.ceil(Math.max(...regs.map(x => x.pct)) / CS.radarStep) * CS.radarStep)
  );
  const realPct = regs.map(x => Math.round(x.pct));
  mkChart('chRadar', {
    type: 'radar',
    data: {
      labels: regs.map(x => x.label),
      datasets: [
        {
          label: 'Your Volume',
          real: realPct,
          data: realPct.map(v => Math.min(v, CS.radarMax)),
          borderColor: blue,
          backgroundColor: blue + '33',
          pointBackgroundColor: blue,
          pointRadius: CS.radarPoint,
          borderWidth: 2
        },
        {
          label: `Minimum (${PERCENT}%)`,
          data: regs.map(() => PERCENT),
          borderColor: green,
          borderDash: CS.minDash,
          pointRadius: 0,
          borderWidth: 2,
          fill: false
        }
      ]
    },
    options: radarOpts(rMax),
    plugins: [ringLabels()]
  });
}

/** The lift picked on Stats: its best set each workout (display.ts chartReads), its PRs marked, and its RIR at the top load. */
function liftChart(I: Idx, { blue, green, yellow }: Pal): void {
  const exId = typeof ui.dashEx === 'string' ? ui.dashEx : null;
  const all = exId ? I.byEx[exId] : undefined;
  if (exId && all && !noE1(EX(exId)) && all.length) {
    // The same choice as the section above: the 1RM estimate, or the best set itself.
    const exE = EX(exId);
    const { est: e1Mode, reads } = chartReads(exId);
    const exps = reads.map(q => q.x);
    const e0 = exps[0];
    if (e0) {
      // Real dates on the x axis, counted in days from the first session.
      const base = e0.date;
      const xs = exps.map(x => daysBetween(base, x.date));
      const lastX = xs[xs.length - 1] ?? 0;
      /* The line plots the same estimate as the tile, the table and All-time
         bests, so their numbers agree. With no estimate said, its height has no unit a lifter knows, so the axis
         shows no numbers and a point says its set. */
      const vals = reads.map(q => (e1Mode ? +fmtE(exE, q.v) : q.v)),
        setAt = reads.map(q => setShort(exE, q.set));
      // A PR as Recent PRs counts it: a session with a set stronger than every earlier one.
      const prOf = exps.map(x => I.prs.find(q => q.big && q.exId === exId && q.sid === x.sid) || null);
      const isPR = prOf.map(p => !!p);
      // A rep PR can land below an earlier best estimate, which read as a mistake
      // when every PR looked the same. New-best sessions are filled, rep PRs hollow.
      const prType = prOf.map(p => (p ? (p.type === 'Weight PR' && p.value != null ? 'WeightE1' : p.type) : null));
      const surf = cssv('--surface');
      /* A session its trend leaves out (V, 2026-12-07: a deload "can be a different looking" point, never pulling the
         line down): a deload or lighter session, or one read lighter, is a hollow point the line passes by, said in its
         tooltip; the line joins the sessions around it. A session held for an injury stays on the line, as its trend
         reads it, in a ring of the injury's colour. */
      const outOf: (string | null)[] = exps.map(x => (x.deload ? 'Deload' : x.light || x.auto ? 'Lighter' : null));
      const red = cssv('--red');
      const kept = (_: unknown, i: number): boolean => !outOf[i];
      const left = (_: unknown, i: number): boolean => !!outOf[i];
      const pts = vals.map((v, i) => ({ x: xs[i], y: v }));
      const outKinds = ['Deload', 'Lighter'].filter(k => outOf.includes(k));
      const held = exps.map(x => x.held).filter(kept);
      // Monotone interpolation: a smoothed curve must never draw a value above or
      // below what was actually logged between two sessions.
      const ds: unknown[] = [
        {
          label: e1Mode ? `Best estimate (${liftU(exE)}${loadNote(exE)})` : `Best set (${liftU(exE)}${loadNote(exE)})`,
          data: pts.filter(kept),
          borderColor: blue,
          backgroundColor: blue + '1f',
          fill: 'start',
          cubicInterpolationMode: 'monotone',
          yAxisID: 'y',
          pointRadius: isPR.filter(kept).map(x => (x ? CS.prRadius : CS.pointRadius)),
          pointStyle: isPR.filter(kept).map(x => (x ? 'rectRot' : 'circle')),
          pointBorderWidth: isPR.filter(kept).map(x => (x ? 2 : 1)),
          pointBackgroundColor: prType
            .filter(kept)
            .map((t, i) => (held[i] ? surf : t === 'e1RM' || t === 'WeightE1' ? green : t ? surf : blue)),
          pointBorderColor: isPR.filter(kept).map((x, i) => (held[i] ? red : x ? green : blue))
        },
        ...(outKinds.length
          ? [
              {
                label: outKinds.join(' or '),
                data: pts.filter(left),
                showLine: false,
                yAxisID: 'y',
                borderColor: blue + CS.outAlpha,
                backgroundColor: surf,
                pointRadius: CS.prRadius,
                pointHoverRadius: CS.hoverRadius,
                pointBorderWidth: 2,
                pointStyle: isPR.filter(left).map(x => (x ? 'rectRot' : 'circle')),
                pointBackgroundColor: surf,
                pointBorderColor: isPR.filter(left).map(x => (x ? green + CS.outAlpha : blue + CS.outAlpha))
              }
            ]
          : [])
      ];
      const outWord = outOf.filter(left),
        said = [setAt.filter(kept), setAt.filter(left)];
      const eo = baseOpts();
      if (!e1Mode) eo.scales.y = { ...eo.scales.y, ticks: { ...eo.scales.y.ticks, display: false } };
      const win = dayWindow(base, lastX, 'ex', CS.exDays, 'all');
      const ax = dayAxis(base, win);
      eo.scales.x = { ...eo.scales.x, ...ax, ticks: { ...eo.scales.x.ticks, ...ax.ticks } };
      eo.interaction = { mode: 'nearest', axis: 'x', intersect: false };
      const prWords: Record<string, string> = {
        e1RM: e1Mode ? 'New best estimate' : 'PR: your strongest set yet',
        WeightE1: e1Mode ? 'Weight PR and a new best estimate' : 'Weight PR: more weight than ever before',
        'Weight PR': 'Weight PR: more weight than ever before'
      };
      eo.plugins.tooltip = {
        callbacks: {
          title: its => (its[0] ? fmtDateLong(addDays(base, Math.round(its[0].parsed.x))) : ''),
          // The set itself; the estimate it gives beside it, where one is said.
          label: it => {
            const set = said[it.datasetIndex]?.[it.dataIndex];
            return set == null
              ? `${it.dataset.label ?? ''}: ${it.formattedValue}`
              : e1Mode
                ? `${set}, est. 1RM ${it.formattedValue}`
                : set;
          },
          afterLabel: it => {
            if (it.datasetIndex === 1 && outKinds.length) return `${outWord[it.dataIndex] || ''}: not in the trend`;
            if (it.datasetIndex === 0 && held[it.dataIndex]) return "Injury: held at last time's load";
            const t = prType.filter(kept)[it.dataIndex];
            return it.datasetIndex === 0 && t ? prWords[t] || 'Rep PR: more reps at a load than ever before' : '';
          }
        }
      };
      if (state.settings.rirMode !== 'off' && exps.some(x => x.topRir != null)) {
        ds.push({
          label: 'RIR at Top Load',
          // The sessions the trend reads, as the line above: a deload's easy sets say nothing of effort at work.
          data: exps.map((x, i) => ({ x: xs[i], y: x.topRir == null || outOf[i] ? null : r1(x.topRir) })),
          borderColor: yellow,
          backgroundColor: yellow,
          borderDash: CS.rirDash,
          borderWidth: CS.rirWidth,
          pointRadius: 2,
          spanGaps: true,
          fill: false,
          yAxisID: 'y1'
        });
        eo.scales.y1 = {
          position: 'right',
          min: 0,
          max: RIR_CALL_TOP,
          ticks: { color: cssv('--muted'), stepSize: 1 },
          grid: { drawOnChartArea: false },
          border: { display: false },
          title: { display: true, text: 'RIR', color: cssv('--muted') }
        };
      }
      mkChart('chEx', { type: 'line', data: { datasets: ds }, options: eo });
    }
  }
}

/* One bar per week, split by the session it came from. Session-by-session
   bars alternated chest days with leg days, which are not comparable; weeks
   are. The unfinished current week is labelled as such. */
function volumeChart(I: Idx, sFirst: string | null, { blue, green, muted, yellow }: Pal): void {
  const win = weekWindow(sFirst, 'vol', CHART_WEEKS);
  const wks = win.map(w => w.wk);
  if (win.length) {
    const baseName = (n: string | null | undefined): string =>
      String(n || 'Session').replace(/ \((lighter|deload)\)$/i, '');
    const types: string[] = [];
    const byT: Record<string, (number | null)[]> = {};
    for (const x of I.sessVol) {
      const i = wks.indexOf(weekStart(x.date));
      if (i < 0) continue;
      const t = baseName(x.day);
      let row = byT[t];
      if (!row) {
        row = byT[t] = wks.map((_, j) => ((win[j] || { fut: false }).fut ? null : 0));
        types.push(t);
      }
      row[i] = (row[i] || 0) + x.vol;
    }
    const pal = [blue, green, yellow, cssv('--red'), '#8b5cf6', '#14b8a6', '#f97316', muted];
    const vo = baseOpts();
    vo.scales.x.stacked = true;
    vo.scales.y.stacked = true;
    const labels = weekAxis(win, vo);
    const ax = breakAxis(win, labels);
    vo.plugins.tooltip = {
      filter: it => it.raw != null,
      callbacks: {
        title: its => {
          const w = its[0] ? wks[its[0].dataIndex] : undefined;
          return w ? `Week of ${fmtDate(w)}` : '';
        },
        label: it => `${it.dataset.label}: ${Math.round(Number(it.raw)).toLocaleString()} ${appU()}`,
        footer: its => {
          const it = its[0];
          if (!it) return '';
          const i = it.dataIndex;
          const tot = types.reduce((a, t) => a + (toDApp((byT[t] || [])[i] || 0) ?? 0), 0);
          return `Week total: ${Math.round(tot).toLocaleString()} ${appU()}`;
        }
      }
    };
    mkChart('chVol', {
      type: 'bar',
      data: {
        labels: ax.labels,
        datasets: types.map((t, i) => ({
          label: t,
          data: (byT[t] || []).map(v => (v == null ? null : Math.round(toDApp(v) ?? 0))),
          backgroundColor: ax.off.map(o => {
            const c = pal[i % pal.length] || muted;
            return i < pal.length ? (o ? stripes(c) : c) : o ? stripes(c, '99') : c + '99';
          }),
          borderRadius: 2,
          stack: 'v'
        }))
      },
      options: vo
    });
  }
}

/** Bodyweight: each weigh-in and the average of the week up to it. */
function bodyweightChart({ blue, muted }: Pal): void {
  const bw = [...state.bodyweights].sort((a, b) => (a.date < b.date ? -1 : 1));
  const b0 = bw[0];
  if (b0) {
    const avg = bw.map(b => {
      const from = addDays(b.date, -(WEEK_DAYS - 1));
      const w = bw.filter(x => x.date >= from && x.date <= b.date);
      return r1(toDBody(w.reduce((a, x) => a + x.kg, 0) / w.length) ?? 0);
    });
    const base = b0.date;
    const xs = bw.map(b => daysBetween(base, b.date));
    const win = dayWindow(base, xs[xs.length - 1] ?? 0, 'bw', CS.bwDays, 'all');
    const ax = dayAxis(base, win);
    const bo = baseOpts();
    bo.scales.x = { ...bo.scales.x, ...ax, ticks: { ...bo.scales.x.ticks, ...ax.ticks } };
    bo.interaction = { mode: 'nearest', axis: 'x', intersect: false };
    bo.plugins.tooltip = {
      callbacks: { title: its => (its[0] ? fmtDateLong(addDays(base, Math.round(its[0].parsed.x))) : '') }
    };
    mkChart('chBW', {
      type: 'line',
      data: {
        datasets: [
          {
            label: `Bodyweight (${bodyU()})`,
            data: bw.map((b, i) => ({ x: xs[i], y: r1(toDBody(b.kg) ?? 0) })),
            borderColor: muted,
            backgroundColor: muted,
            pointRadius: 2,
            showLine: false
          },
          {
            label: `${WEEK_DAYS}-day average`,
            data: avg.map((v, i) => ({ x: xs[i], y: v })),
            borderColor: blue,
            pointRadius: 0,
            tension: CS.tension,
            borderWidth: 2
          }
        ]
      },
      options: bo
    });
  }
}

/** Draws Stats' charts into the canvases its template left, one function a chart. */
export function mountCharts(): void {
  const C = window.Chart;
  if (!C) return;
  const I = IDX();
  const pal: Pal = { blue: cssv('--blue'), green: cssv('--green'), muted: cssv('--muted'), yellow: cssv('--yellow') };
  chartDefaults(C, pal.muted);
  const sFirst = firstDate(state.sessions);
  muscleChart(I, sFirst, pal);
  radarChart(pal);
  liftChart(I, pal);
  volumeChart(I, sFirst, pal);
  bodyweightChart(pal);
}
