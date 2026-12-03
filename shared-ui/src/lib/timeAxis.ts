import type { SeriesByNode } from "./groupReadings";
import { LIVE_WINDOW_MS } from "./liveState";

/** One moment on a chart: `t` is ms since 1970, and for node i (its position
 * in the node list) `v<i>` is the reading, `e<i>` the lag estimate and `u<i>`
 * the unit. Index-based keys, so no node name can clash with another key. */
export interface ChartRow {
  t: number;
  [key: string]: number | string | undefined;
}

/** Merges every node's series into one list in time order. Recharts then draws
 * all nodes on one shared axis; given a separate series per node it instead
 * lines them up one after another, so times could run backwards. Points whose
 * timestamp can't be read are left out. */
export function chartRows(seriesByNode: SeriesByNode): ChartRow[] {
  const rows = new Map<number, ChartRow>();
  Object.keys(seriesByNode).forEach((nodeId, i) => {
    for (const point of seriesByNode[nodeId]) {
      const t = Date.parse(point.timestamp);
      if (Number.isNaN(t)) continue;
      let row = rows.get(t);
      if (!row) rows.set(t, (row = { t }));
      row[`v${i}`] = point.value;
      row[`u${i}`] = point.unit;
      if (point.estimate !== undefined) row[`e${i}`] = point.estimate;
    }
  });
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const STEPS = [
  ...[1, 2, 5, 10, 15, 30].map((n) => n * SECOND),
  ...[1, 2, 5, 10, 15, 30].map((n) => n * MINUTE),
  ...[1, 2, 3, 6, 12].map((n) => n * HOUR),
  DAY,
];
const MAX_INTERVALS = 4;

/** Axis range and round-numbered tick times (local clock) for rows in time
 * order. `undefined` with no rows. */
export function timeAxis(rows: ChartRow[]): { domain: [number, number]; ticks: number[] } | undefined {
  if (rows.length === 0) return undefined;
  let lo = rows[0].t;
  let hi = rows[rows.length - 1].t;
  if (lo === hi) {
    lo -= SECOND;
    hi += SECOND;
  }
  const rawStep = (hi - lo) / MAX_INTERVALS;
  const step = STEPS.find((s) => s >= rawStep) ?? Math.ceil(rawStep / DAY) * DAY;
  const offset = new Date(lo).getTimezoneOffset() * MINUTE;
  const ticks: number[] = [];
  for (let t = Math.ceil((lo - offset) / step) * step + offset; t <= hi; t += step) ticks.push(t);
  return { domain: [lo, hi], ticks };
}

/** Share of a live chart's width given to readings older than LIVE_WINDOW_MS. */
export const PAST_SHARE = 0.3;

export interface LiveAxis {
  /** Where a time sits across the chart: 0 = left edge, 1 = right edge. */
  position: (t: number) => number;
  /** Tick positions, and the time each one stands for. */
  ticks: number[];
  timeAt: Map<number, number>;
  /** Where squeezed readings end and normal scale begins; undefined until
   * there is anything to squeeze. */
  split?: number;
}

/** X-axis for a live chart. New readings are always drawn at the same scale
 * (the newest LIVE_WINDOW_MS fills the right part). The chart first fills from
 * the left; once full, older readings are squeezed together into the left
 * PAST_SHARE instead of scrolling out of view. */
export function liveAxis(rows: ChartRow[]): LiveAxis | undefined {
  if (rows.length === 0) return undefined;
  const lo = rows[0].t;
  const hi = rows[rows.length - 1].t;
  const fullSpan = LIVE_WINDOW_MS / (1 - PAST_SHARE);
  const squeezed = hi - lo > fullSpan;
  const cutoff = hi - LIVE_WINDOW_MS;

  const position = (t: number) => {
    if (!squeezed) return (t - lo) / fullSpan;
    if (t >= cutoff) return PAST_SHARE + ((t - cutoff) / LIVE_WINDOW_MS) * (1 - PAST_SHARE);
    return ((t - lo) / (cutoff - lo)) * PAST_SHARE;
  };

  const times: number[] = squeezed ? [lo] : [];
  const from = squeezed ? cutoff : lo;
  const to = squeezed ? hi : lo + fullSpan;
  for (let t = Math.ceil(from / MINUTE) * MINUTE; t <= to; t += MINUTE) times.push(t);
  const timeAt = new Map(times.map((t) => [position(t), t]));
  return { position, ticks: [...timeAt.keys()], timeAt, split: squeezed ? PAST_SHARE : undefined };
}
