import { THRESHOLDS } from "../config/thresholds";
import type { MinimalReading, SensorType } from "../types";
import { getStatus, STATUS_COLOR, type ThresholdStatus } from "./thresholdStatus";
import { isFresh as isFreshAt, newestTime } from "./freshness";
import type { LatestByNode } from "./worstReading";

export interface SuitSpot {
  nodeId: string;
  label: string;
  /** Position in SuitView's 300 x 560 drawing. */
  x: number;
  y: number;
}

/** Where each node sits on the suit, seen from the front (so the wearer's
 * left is on the viewer's right). The names are the ground box's
 * (GroundBox/firmware/lib/ground_box/translate.cpp), plus "-02" for each
 * limb's second node. Today the ground box averages a limb's two nodes and
 * sends only "-01", so the "-02" circles stay grey until it sends both. */
export const SUIT_SPOTS: SuitSpot[] = [
  { nodeId: "helmet-01", label: "Helmet", x: 150, y: 72 },
  { nodeId: "chest-01", label: "Chest", x: 150, y: 168 },
  { nodeId: "r-arm-01", label: "Right arm 1", x: 85, y: 187 },
  { nodeId: "r-arm-02", label: "Right arm 2", x: 57, y: 266 },
  { nodeId: "l-arm-01", label: "Left arm 1", x: 215, y: 187 },
  { nodeId: "l-arm-02", label: "Left arm 2", x: 243, y: 266 },
  { nodeId: "r-leg-01", label: "Right leg 1", x: 122, y: 338 },
  { nodeId: "r-leg-02", label: "Right leg 2", x: 116, y: 445 },
  { nodeId: "l-leg-01", label: "Left leg 1", x: 178, y: 338 },
  { nodeId: "l-leg-02", label: "Left leg 2", x: 184, y: 445 },
];

/** "Left arm 1" for "l-arm-01"; a node that isn't on the suit keeps its id. */
export function nodeLabel(nodeId: string): string {
  return SUIT_SPOTS.find((spot) => spot.nodeId === nodeId)?.label ?? nodeId;
}

export interface NodeState {
  nodeId: string;
  /** Reporting now. An inactive node is drawn grey. */
  active: boolean;
  /** Worst status among the node's current readings. */
  status: ThresholdStatus;
  /** 0 = best (green) to 1 = danger (red), from the node's worst reading;
   * undefined if none of its readings can be judged. */
  severity?: number;
  readings: MinimalReading[];
  /** Sensors of an active node that have stopped reporting. */
  silentSensors: SensorType[];
}

/** How bad one reading is, 0..1, agreeing with getStatus: ok stays under 0.4
 * (green), warn is 0.5-0.85 (yellow to orange), danger is 1 (red). */
export function severity(reading: MinimalReading): number | undefined {
  const { sensor_type, value, unit } = reading;
  const status = getStatus(sensor_type, value, unit);
  if (status === "unknown") return undefined;
  if (status === "danger") return 1;

  const { okRange, warnRange, min } = THRESHOLDS[sensor_type];
  if (status === "warn") {
    const high = value > okRange[1];
    const edge = high ? okRange[1] : okRange[0];
    const limit = high ? warnRange[1] : warnRange[0];
    return 0.5 + 0.35 * (Math.abs(value - edge) / Math.abs(limit - edge));
  }
  // A range from the bottom of the scale (CO2 from 0) is only bad upward.
  const middle = okRange[0] <= min ? okRange[0] : (okRange[0] + okRange[1]) / 2;
  const distance = Math.min(1, Math.abs(value - middle) / (okRange[1] - middle));
  return 0.35 * distance ** 2;
}

/** Green (0) through yellow (0.5) to red (1). */
export function severityColor(s: number): string {
  const [from, to, f] =
    s <= 0.5 ? [STATUS_COLOR.ok, STATUS_COLOR.warn, s / 0.5] : [STATUS_COLOR.warn, STATUS_COLOR.danger, (s - 0.5) / 0.5];
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const mix = [0, 1, 2].map((i) => Math.round(part(from, i) + (part(to, i) - part(from, i)) * Math.min(Math.max(f, 0), 1)));
  return `#${mix.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const RANK: Record<ThresholdStatus, number> = { ok: 0, unknown: 1, warn: 2, danger: 3 };

/** Every node seen so far. `streaming` is false when nothing at all is
 * arriving any more; then no node counts as active. Readings are current if
 * close to `at`: the replayed moment, or by default the newest reading. */
export function nodeStates(
  latest: LatestByNode,
  streaming: boolean,
  at: number = newestTime(latest),
): Record<string, NodeState> {
  const byNode: Record<string, MinimalReading[]> = {};
  for (const nodes of Object.values(latest)) {
    for (const reading of Object.values(nodes ?? {})) {
      (byNode[reading.node_id] ??= []).push(reading);
    }
  }

  const out: Record<string, NodeState> = {};
  for (const [nodeId, readings] of Object.entries(byNode)) {
    const isFresh = (r: MinimalReading) => isFreshAt(r, at);
    const fresh = readings.filter(isFresh);
    const active = streaming && fresh.length > 0;
    const severities = fresh.map(severity).filter((s): s is number => s !== undefined);
    out[nodeId] = {
      nodeId,
      active,
      status: fresh
        .map((r) => getStatus(r.sensor_type, r.value, r.unit))
        .reduce<ThresholdStatus>((a, b) => (RANK[b] > RANK[a] ? b : a), "ok"),
      severity: severities.length ? Math.max(...severities) : undefined,
      readings,
      silentSensors: active ? readings.filter((r) => !isFresh(r)).map((r) => r.sensor_type) : [],
    };
  }
  return out;
}
