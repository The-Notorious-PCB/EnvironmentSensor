import type { SensorType } from "../types";
import type { SeriesByNode } from "./groupReadings";
import type { LatestByNode } from "./worstReading";

type Grouped = Partial<Record<SensorType, SeriesByNode>>;

/** First and last reading time (ms) of a session; undefined if empty. */
export function sessionSpan(grouped: Grouped): [number, number] | undefined {
  let lo = Infinity;
  let hi = -Infinity;
  for (const nodes of Object.values(grouped)) {
    for (const series of Object.values(nodes)) {
      for (const point of series) {
        const t = Date.parse(point.timestamp);
        if (t < lo) lo = t;
        if (t > hi) hi = t;
      }
    }
  }
  return lo <= hi ? [lo, hi] : undefined;
}

/** What each sensor had last reported at time `t` (series in time order). */
export function snapshotAt(grouped: Grouped, t: number): LatestByNode {
  const out: LatestByNode = {};
  for (const [type, nodes] of Object.entries(grouped) as [SensorType, SeriesByNode][]) {
    for (const [node, series] of Object.entries(nodes)) {
      let lo = 0;
      let hi = series.length; // first point after t
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (Date.parse(series[mid].timestamp) <= t) lo = mid + 1;
        else hi = mid;
      }
      if (lo === 0) continue;
      const { timestamp, value, unit } = series[lo - 1];
      (out[type] ??= {})[node] = { sensor_type: type, node_id: node, timestamp, value, unit };
    }
  }
  return out;
}
