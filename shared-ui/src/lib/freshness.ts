import { useEffect, useState } from "react";
import type { MinimalReading, SensorType } from "../types";
import { getStatus } from "./thresholdStatus";
import { SILENT_AFTER_MS, type LatestByNode } from "./worstReading";

/** Time (ms) of the newest reading of any node, -Infinity with none. */
export function newestTime(latest: LatestByNode): number {
  let newest = -Infinity;
  for (const nodes of Object.values(latest)) {
    for (const reading of Object.values(nodes ?? {})) newest = Math.max(newest, Date.parse(reading.timestamp));
  }
  return newest;
}

/** Whether `reading` is current, given the newest reading of any node. */
export function isFresh(reading: MinimalReading, newest: number): boolean {
  return newest - Date.parse(reading.timestamp) <= SILENT_AFTER_MS;
}

/** Whether readings are still arriving, re-checked every second. Goes by
 * this computer's clock and when readings arrived, not by their timestamps,
 * so a wrong clock on the suit's side can't make live data look old.
 * `lastArrival` is Date.now() of the last one; null if none has come. */
export function useStreaming(lastArrival: number | null): boolean {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return lastArrival !== null && now - lastArrival <= SILENT_AFTER_MS;
}

export interface Danger {
  reading: MinimalReading;
  /** The sensor has gone silent since: its last word was danger. */
  silent: boolean;
}

/** Every sensor whose last reading was in the danger range, in a steady
 * order. One that then goes silent stays listed until it reports a safe
 * value: losing a sensor must not cancel its alarm. */
export function currentDangers(latest: LatestByNode, streaming: boolean): Danger[] {
  const newest = newestTime(latest);
  const out: Danger[] = [];
  for (const type of Object.keys(latest).sort() as SensorType[]) {
    for (const node of Object.keys(latest[type] ?? {}).sort()) {
      const reading = latest[type]![node];
      if (getStatus(reading.sensor_type, reading.value, reading.unit) !== "danger") continue;
      out.push({ reading, silent: !streaming || !isFresh(reading, newest) });
    }
  }
  return out;
}
