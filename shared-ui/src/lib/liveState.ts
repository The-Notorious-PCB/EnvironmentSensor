import type { MinimalReading, SensorType } from "../types";
import type { SeriesByNode, SeriesPoint } from "./groupReadings";
import type { LatestByNode } from "./worstReading";

/** The newest stretch of a live chart, always drawn at the same scale.
 * Everything older is squeezed into the left part (lib/timeAxis.ts). */
export const LIVE_WINDOW_MS = 2 * 60_000;

// Per node and sensor. Beyond these, older points are thinned out, so a
// session of many hours still draws quickly.
const MAX_RECENT = 600;
const MAX_PAST = 400;

/** Everything a live view shows, for one session. */
export interface LiveState<T extends MinimalReading = MinimalReading> {
  latest: LatestByNode<T>;
  history: Partial<Record<SensorType, SeriesByNode>>;
  sessionId?: string;
  /** Newest reading time so far (ms). */
  newest: number;
}

export function emptyLiveState<T extends MinimalReading>(): LiveState<T> {
  return { latest: {}, history: {}, newest: -Infinity };
}

/** Adds one live reading. `point` is the same reading as a chart point (with
 * its lag estimate, if any). A newer session starts over; late readings of an
 * older session are ignored, so they can't mix into the current one. */
export function appendLive<T extends MinimalReading>(
  state: LiveState<T>,
  reading: T,
  point: SeriesPoint,
): LiveState<T> {
  const t = Date.parse(reading.timestamp);
  if (Number.isNaN(t)) return state;
  if (reading.session_id !== state.sessionId && state.newest !== -Infinity) {
    if (t <= state.newest) return state;
    state = emptyLiveState<T>();
  }

  const { sensor_type: type, node_id: node } = reading;
  const newest = Math.max(state.newest, t);
  const previous = state.latest[type]?.[node];
  const isNewest = !previous || t >= Date.parse(previous.timestamp);
  return {
    sessionId: reading.session_id,
    newest,
    latest: isNewest ? { ...state.latest, [type]: { ...state.latest[type], [node]: reading } } : state.latest,
    history: {
      ...state.history,
      [type]: {
        ...state.history[type],
        [node]: addPoint(state.history[type]?.[node] ?? [], point, t, newest - LIVE_WINDOW_MS),
      },
    },
  };
}

/** The state after all of `entries` (one session's readings, in time order,
 * with their chart points). Same result as appending them one by one, apart
 * from how old points are thinned, but fast enough for a whole session. */
export function buildLive<T extends MinimalReading>(entries: { reading: T; point: SeriesPoint }[]): LiveState<T> {
  const state = emptyLiveState<T>();
  for (const { reading, point } of entries) {
    const t = Date.parse(reading.timestamp);
    if (Number.isNaN(t)) continue;
    const { sensor_type: type, node_id: node } = reading;
    state.sessionId = reading.session_id;
    state.newest = Math.max(state.newest, t);
    (state.latest[type] ??= {})[node] = reading;
    ((state.history[type] ??= {})[node] ??= []).push(point);
  }
  const cutoff = state.newest - LIVE_WINDOW_MS;
  for (const nodes of Object.values(state.history)) {
    for (const [node, series] of Object.entries(nodes)) nodes[node] = thinPast(series, cutoff);
  }
  return state;
}

/** A series with few enough points to redraw often (suit replay). */
export function thinTo(series: SeriesPoint[], max: number): SeriesPoint[] {
  let out = series;
  while (out.length > max) out = thin(out);
  return out;
}

function addPoint(series: SeriesPoint[], point: SeriesPoint, t: number, cutoff: number): SeriesPoint[] {
  const time = (p: SeriesPoint) => Date.parse(p.timestamp);
  let at = series.length;
  while (at > 0 && time(series[at - 1]) > t) at--; // a late arrival goes where it belongs
  return thinPast([...series.slice(0, at), point, ...series.slice(at)], cutoff);
}

function thinPast(all: SeriesPoint[], cutoff: number): SeriesPoint[] {
  const time = (p: SeriesPoint) => Date.parse(p.timestamp);
  let split = all.length;
  while (split > 0 && all.length - split < MAX_RECENT && time(all[split - 1]) >= cutoff) split--;
  if (split <= MAX_PAST) return all;
  return [...thinTo(all.slice(0, split), MAX_PAST), ...all.slice(split)];
}

/** Halves a series, keeping the lowest and highest of every four points, so
 * a brief spike into danger never disappears from the chart. */
function thin(points: SeriesPoint[]): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 0; i < points.length; i += 4) {
    const group = points.slice(i, i + 4);
    let lo = 0;
    let hi = 0;
    group.forEach((p, j) => {
      if (p.value < group[lo].value) lo = j;
      if (p.value > group[hi].value) hi = j;
    });
    // Always keeps two: with equal values, the group's first and last.
    if (lo === hi) hi = group.length - 1;
    for (const j of [...new Set([lo, hi])].sort((a, b) => a - b)) out.push(group[j]);
  }
  return out;
}
