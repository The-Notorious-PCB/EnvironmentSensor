import type { SeriesByNode } from "./groupReadings";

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
