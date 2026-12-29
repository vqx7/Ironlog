/* Stats' charts: drawn with Chart.js after Stats is drawn,
   into the canvases its template leaves (chMuscle, chRadar, chVol, chBW), and a lift's on its page (chEx), from the same readings the screen's numbers use, and taken down
   before every draw (killCharts). Moved from src/22-plan-stats.js with Stats,
   with the chart windows Stats and its charts share. Chart.js is loaded by
   the page (03-body.html); without it nothing is drawn and every number on
   the page still reads, as Stats says. */

import type { MuscleKey } from './types';
import { firstDate, rangeWeeks, weeksSpan, CHART_WEEKS } from './charts';
import { fmtDate, workoutName } from './format';
import { addDays, daysBetween, r1, today, WEEK_DAYS, PERCENT } from './util';
import { log } from './storage';
import { appU, bodyU, weekWord, IDX, regionBalance, toDApp, targetNow, toDBody, weekStart, exOn } from './live';
import type { Idx } from './model';
import { state } from './store';
import { fmtDateLong, regionSrc, setShort, prWords } from './display';
import { rangeKey } from './view';
import { RIR_CALL_TOP } from './formulas';
import { liftMachineShown, liftWhatShown, LIFT_CHART, liftRange, chartReads } from './liftview';

/** The sets logged without a rating, as the chart's key names them. */
const BLANK = 'RIR Blank';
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
  exDays: 14,
  /* A lift's own chart: its line, the most ticks up its side, the best point with its words and the room over them, the
     points past which only PRs and the best are marked, the gradient's stops and its fill's alpha (about 20%). */
  liftLine: 3,
  liftTicks: 4,
  bestRadius: 6,
  bestFont: 13,
  bestRoom: 20,
  many: 40,
  holoAt: [0, 0.4, 0.7, 1],
  fillAlpha: '33',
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
  precision?: number | undefined;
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
      display?: boolean;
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
  layout?: { padding: { top: number; right: number } };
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
  plugins?: readonly (RadarPlugin | LinePlugin)[] | undefined;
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
/** A plugin of a line chart's own. */
interface LinePlugin {
  id: string;
  afterDatasetsDraw(chart: LineDrawn): void;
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

/** The theme's colors the charts are drawn in. */
const palette = (): Pal => ({
  blue: cssv('--blue'),
  green: cssv('--green'),
  muted: cssv('--muted'),
  yellow: cssv('--yellow')
});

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

/** Draws a muscle's weekly sets into its page's canvas: a bar a week, the target as a band. */
export function mountMuscleChart(m: MuscleKey): void {
  const C = window.Chart;
  if (!C) return;
  chartDefaults(C, cssv('--muted'));
  const I = IDX(),
    { blue, green } = palette(),
    win = weekWindow(firstDate(state.sessions), 'muscle', CHART_WEEKS);
  if (win.length) {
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
    // Named only where drawn: never the band's lower edge, nor blank ratings where ratings are off.
    const rated = state.settings.rirMode !== 'off';
    const named = (label: string | undefined): boolean => label !== '_bandLo' && (rated || label !== BLANK);
    mOpts.plugins.legend.labels.filter = it => named(it.text);
    mOpts.plugins.tooltip = {
      filter: it => named(it.dataset.label) && (!(win[it.dataIndex] || { fut: false }).fut || it.datasetIndex > 1),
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
            label: rated ? 'RIR Logged' : 'Weekly Sets',
            data: confV,
            backgroundColor: ax.off.map(o => (o ? stripes(blue) : blue)),
            yAxisID: 'y'
          },
          {
            label: BLANK,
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
          label: 'Your Sets',
          real: realPct,
          data: realPct.map(v => Math.min(v, CS.radarMax)),
          borderColor: blue,
          backgroundColor: blue + '33',
          pointBackgroundColor: blue,
          pointRadius: CS.radarPoint,
          borderWidth: 2
        },
        {
          label: `Minimum ${PERCENT}%`,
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

/* A lift's chart, on its own page: a point a workout on one machine, by what the page shows (liftview.ts chartReads). The
   line runs through the app's own gradient; the best point of those on show is gold and says its number. A PR is a
   diamond, filled where it is the strongest set yet. A workout its trend leaves out (V, 2026-12-07: a deload "can be a
   different looking" point, never pulling the line down) is a hollow, faded point the line passes by; one held for an
   injury stays on the line, as its trend reads it, in a ring of the injury's colour. Touched, a point says its workout. */
/** Draws a lift's chart into its page's canvas. */
export function mountLiftChart(exId: string): void {
  const C = window.Chart;
  if (!C) return;
  const mk = liftMachineShown(exId),
    ex = exOn(exId, mk),
    what = liftWhatShown(exId, mk),
    { points, numbers, said } = chartReads(exId, mk, what),
    base = points[0]?.x.date;
  if (points.length < 2 || !base) return;
  chartDefaults(C, cssv('--muted'));
  const I = IDX(),
    surf = cssv('--bg'),
    gold = cssv('--gold'),
    line = cssv('--holo-2'),
    red = cssv('--red'),
    ink = cssv('--muted');
  const at = points.map(p => {
    const pr = I.prs.find(q => q.big && q.exId === exId && q.sid === p.x.sid) ?? null,
      out = p.x.deload ? 'Deload' : p.x.light || p.x.auto ? 'Lighter' : null;
    return {
      p,
      x: daysBetween(base, p.x.date),
      y: p.v,
      pr,
      out,
      top: !!pr && (pr.type === 'e1RM' || (pr.type === 'Weight PR' && pr.value != null))
    };
  });
  const win = dayWindow(base, at[at.length - 1].x, LIFT_CHART, CS.exDays, liftRange(points.map(p => p.x.date))),
    seen = at.filter(q => !q.out && q.x >= win.min),
    best = seen.reduce<(typeof at)[number] | null>((a, q) => (!a || q.y > a.y ? q : a), null),
    many = seen.length > CS.many;
  const on = at.filter(q => !q.out),
    off = at.filter(q => q.out);
  const ds: unknown[] = [
    {
      data: on.map(q => ({ x: q.x, y: q.y })),
      borderColor: (c: DrawCtx) => sweep(c.chart, false),
      backgroundColor: (c: DrawCtx) => sweep(c.chart, true),
      borderWidth: CS.liftLine,
      fill: 'start',
      // Monotone: a smoothed curve must never draw a value above or below what was logged between two workouts.
      cubicInterpolationMode: 'monotone',
      yAxisID: 'y',
      pointRadius: on.map(q =>
        q === best ? CS.bestRadius : q.pr ? (many ? CS.pointRadius : CS.prRadius) : many ? 0 : CS.pointRadius
      ),
      pointStyle: on.map(q => (q.pr ? 'rectRot' : 'circle')),
      pointBorderWidth: 2,
      pointBackgroundColor: on.map(q => (q === best || q.top ? gold : surf)),
      pointBorderColor: on.map(q => (q.p.x.held ? red : q === best || q.pr ? gold : line))
    },
    {
      data: off.map(q => ({ x: q.x, y: q.y })),
      showLine: false,
      yAxisID: 'y',
      pointRadius: CS.pointRadius,
      pointHoverRadius: CS.hoverRadius,
      pointBorderWidth: 2,
      pointStyle: off.map(q => (q.pr ? 'rectRot' : 'circle')),
      pointBackgroundColor: surf,
      pointBorderColor: off.map(q => (q.pr ? gold : line) + CS.outAlpha)
    }
  ];
  const eo = baseOpts();
  eo.plugins.legend.display = false;
  eo.layout = { padding: { top: typePx(CS.bestRoom), right: CS.hoverRadius } };
  eo.scales.y = {
    ...eo.scales.y,
    ticks: { ...eo.scales.y.ticks, maxTicksLimit: CS.liftTicks, display: numbers, precision: 0 }
  };
  const ax = dayAxis(base, win);
  eo.scales.x = { ...eo.scales.x, ...ax, ticks: { ...eo.scales.x.ticks, ...ax.ticks } };
  eo.interaction = { mode: 'nearest', axis: 'x', intersect: false };
  const of = (it: TipItem): (typeof at)[number] | undefined => (it.datasetIndex === 0 ? on : off)[it.dataIndex];
  eo.plugins.tooltip = {
    filter: it => it.datasetIndex < 2,
    callbacks: {
      title: its => (its[0] ? fmtDateLong(addDays(base, Math.round(its[0].parsed.x))) : ''),
      // The set itself; what the line says of it beside it.
      label: it => {
        const q = of(it),
          set = q ? setShort(ex, q.p.set) : '',
          y = q ? said(q.p) : '';
        return y === set ? set : `${y}, best set ${set}`;
      },
      afterLabel: it => {
        const q = of(it);
        if (!q) return '';
        return [
          q.out ? `${q.out}: not in the trend` : q.p.x.held ? "Injury: held at last time's weight" : '',
          q.pr ? prWords(q.pr).tag : ''
        ]
          .filter(Boolean)
          .join('\n');
      }
    }
  };
  if (state.settings.rirMode !== 'off' && on.some(q => q.p.x.topRir != null)) {
    ds.push({
      // The workouts the trend reads, as the line: a deload's easy sets say nothing of effort at work.
      data: on.map(q => ({ x: q.x, y: q.p.x.topRir == null ? null : r1(q.p.x.topRir) })),
      borderColor: ink,
      borderDash: CS.rirDash,
      borderWidth: CS.rirWidth,
      pointRadius: 0,
      spanGaps: true,
      fill: false,
      yAxisID: 'y1'
    });
    eo.scales.y1 = {
      position: 'right',
      min: 0,
      max: RIR_CALL_TOP,
      ticks: { color: ink, stepSize: 1 },
      grid: { drawOnChartArea: false },
      border: { display: false },
      title: { display: true, text: 'RIR', color: ink }
    };
  }
  mkChart('chEx', {
    type: 'line',
    data: { datasets: ds },
    options: eo,
    plugins: best ? [bestSaid(on.indexOf(best), said(best.p))] : []
  });
}
/** A line chart as its colours and its own plugin read it: the box its line is drawn in, and where a point fell. */
interface LineDrawn {
  ctx: CanvasRenderingContext2D;
  chartArea?: { left: number; right: number; top: number; bottom: number } | undefined;
  getDatasetMeta(i: number): { data: readonly { x: number; y: number }[] };
}
/** What Chart.js hands a colour that is worked out as the chart is drawn. */
interface DrawCtx {
  chart: LineDrawn;
}
/** The app's gradient along a line chart, or, `under` it, its fill fading down. */
function sweep(ch: LineDrawn, under: boolean): CanvasGradient | string {
  const a = ch.chartArea;
  if (!a) return cssv('--holo-2');
  const g = under
    ? ch.ctx.createLinearGradient(0, a.top, 0, a.bottom)
    : ch.ctx.createLinearGradient(a.left, 0, a.right, 0);
  if (under) {
    g.addColorStop(0, cssv('--holo-2') + CS.fillAlpha);
    g.addColorStop(1, cssv('--holo-2') + '00');
  } else CS.holoAt.forEach((x, i) => g.addColorStop(x, cssv(`--holo-${i + 1}`)));
  return g;
}
/** Writes the best point's own words over it, inside the chart. */
function bestSaid(i: number, words: string): LinePlugin {
  return {
    id: 'bestSaid',
    afterDatasetsDraw: ch => {
      const p = ch.getDatasetMeta(0).data[i],
        a = ch.chartArea,
        g = ch.ctx;
      if (!p || !a) return;
      g.save();
      g.font = `700 ${typePx(CS.bestFont)}px ${window.Chart?.defaults.font.family ?? 'sans-serif'}`;
      g.fillStyle = cssv('--ink');
      g.textBaseline = 'bottom';
      const half = g.measureText(words).width / 2;
      g.textAlign = 'center';
      g.fillText(words, Math.min(Math.max(p.x, a.left + half), a.right - half), p.y - CS.bestRadius - CS.tickPad);
      g.restore();
    }
  };
}

/* One bar per week, split by the session it came from. Session-by-session
   bars alternated chest days with leg days, which are not comparable; weeks
   are. The unfinished current week is labelled as such. */
function volumeChart(I: Idx, sFirst: string | null, { blue, green, muted, yellow }: Pal): void {
  const win = weekWindow(sFirst, 'vol', CHART_WEEKS);
  const wks = win.map(w => w.wk);
  if (win.length) {
    const baseName = (n: string | null | undefined): string => workoutName({ dayName: n });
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
  const pal = palette();
  chartDefaults(C, pal.muted);
  const sFirst = firstDate(state.sessions);
  radarChart(pal);
  volumeChart(I, sFirst, pal);
  bodyweightChart(pal);
}
