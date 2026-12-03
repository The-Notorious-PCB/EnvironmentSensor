import type { SeriesByNode, SeriesPoint } from "./groupReadings";

/** How far back a live chart goes. */
export const LIVE_WINDOW_MS = 2 * 60_000;
const MAX_POINTS = 600; // per node, in case one reports very fast

/** Adds a live reading to one sensor's history and drops points that have
 * fallen out of the window, for every node: otherwise a node that went silent
 * would stretch the time axis further and further back. A node with nothing
 * left keeps its (empty) place, so the other lines keep their colors. */
export function appendRecent(history: SeriesByNode | undefined, nodeId: string, point: SeriesPoint): SeriesByNode {
  const all: SeriesByNode = { ...history, [nodeId]: [...(history?.[nodeId] ?? []), point] };
  let newest = -Infinity;
  for (const series of Object.values(all)) {
    for (const p of series) {
      const t = Date.parse(p.timestamp);
      if (t > newest) newest = t;
    }
  }
  const out: SeriesByNode = {};
  for (const [id, series] of Object.entries(all)) {
    out[id] = series.filter((p) => Date.parse(p.timestamp) >= newest - LIVE_WINDOW_MS).slice(-MAX_POINTS);
  }
  return out;
}
