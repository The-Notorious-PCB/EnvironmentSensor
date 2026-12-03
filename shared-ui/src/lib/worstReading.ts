import { THRESHOLDS } from "../config/thresholds";
import type { MinimalReading, SensorType } from "../types";
import { getStatus, type ThresholdStatus } from "./thresholdStatus";

/** sensor_type -> node_id -> that node's newest reading. */
export type LatestByNode<T extends MinimalReading = MinimalReading> = Partial<
  Record<SensorType, Record<string, T>>
>;

export interface Worst<T extends MinimalReading> {
  reading: T;
  /** How many nodes were compared. */
  nodeCount: number;
  /** Nodes that have stopped reporting, so their last value is out of date. */
  silentNodes: string[];
}

/** A node this far behind the newest one has stopped reporting. The slowest
 * sensor (SCD41) reports every ~5 s. */
export const SILENT_AFTER_MS = 30_000;

// "unknown" outranks "ok": a reading nobody could judge shouldn't hide
// behind a green one.
const SEVERITY: Record<ThresholdStatus, number> = { ok: 0, unknown: 1, warn: 2, danger: 3 };

/** 0 at the middle of the green range, 1 at its edges, more outside. Sorts
 * readings of the same color by how close to (or far past) trouble they are. */
function distanceFromMiddle(reading: MinimalReading): number {
  const { okRange, min } = THRESHOLDS[reading.sensor_type];
  // A range that starts at the bottom of the scale (CO2 from 0) has only one
  // bad direction, so lower is simply better.
  const oneSided = okRange[0] <= min;
  const middle = oneSided ? okRange[0] : (okRange[0] + okRange[1]) / 2;
  return Math.abs(reading.value - middle) / (okRange[1] - middle);
}

/** The reading a gauge should show when several nodes report the same sensor:
 * the one in the worst state, so a bad chest reading can't be hidden by a
 * good helmet reading that arrived after it. */
export function worstReading<T extends MinimalReading>(
  latestByNode: Record<string, T> | undefined,
): Worst<T> | undefined {
  const all = Object.values(latestByNode ?? {});
  if (all.length === 0) return undefined;

  const time = (reading: T) => Date.parse(reading.timestamp);
  const newest = all.reduce((a, b) => (time(b) > time(a) ? b : a));
  const thisSession = all.filter((reading) => reading.session_id === newest.session_id);
  const isSilent = (reading: T) => time(newest) - time(reading) > SILENT_AFTER_MS;
  const reporting = thisSession.filter((reading) => !isSilent(reading));

  const reading = reporting.reduce((worst, candidate) => {
    const bySeverity =
      SEVERITY[getStatus(candidate.sensor_type, candidate.value, candidate.unit)] -
      SEVERITY[getStatus(worst.sensor_type, worst.value, worst.unit)];
    if (bySeverity !== 0) return bySeverity > 0 ? candidate : worst;
    return distanceFromMiddle(candidate) > distanceFromMiddle(worst) ? candidate : worst;
  });
  return {
    reading,
    nodeCount: reporting.length,
    silentNodes: thisSession.filter(isSilent).map((r) => r.node_id).sort(),
  };
}
