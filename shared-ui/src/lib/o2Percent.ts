import type { MinimalReading } from "../types";

/** O2 arrives in two units: percent by volume (the ground box) and partial
 * pressure in kPa (the SCD rig, which streams what its sensor reports). The
 * limits are in percent, so kPa readings are converted for display using the
 * pressure the same node measured: % = 100 x partial / total pressure.
 *
 * Without a pressure reading near enough in time there's no right answer, so
 * the reading keeps its kPa and is shown without a verdict. Stored data is
 * never changed. */

/** A pressure reading this far from the O2 reading is too old to use. */
const MAX_AGE_MS = 60_000;
/** Below this a "pressure" is a fault, not a place someone is breathing. */
const MIN_PRESSURE_KPA = 30;

function isPartialPressure(reading: MinimalReading): boolean {
  return reading.sensor_type === "o2" && reading.unit === "kPa";
}

function isUsablePressure(reading: MinimalReading): boolean {
  return reading.sensor_type === "pressure" && reading.unit === "kPa" && reading.value >= MIN_PRESSURE_KPA;
}

function toPercent<T extends MinimalReading>(reading: T, pressureKpa: number): T {
  return { ...reading, value: (100 * reading.value) / pressureKpa, unit: "%" };
}

/** For live streams: pass every reading through convert(), in arrival order.
 * Uses the node's newest pressure. One instance per subscription. */
export class LiveO2Percent {
  private pressures = new Map<string, { t: number; kpa: number }>();

  convert<T extends MinimalReading>(reading: T): T {
    if (isUsablePressure(reading)) {
      this.pressures.set(reading.node_id, { t: Date.parse(reading.timestamp), kpa: reading.value });
    }
    if (!isPartialPressure(reading)) return reading;
    const pressure = this.pressures.get(reading.node_id);
    if (!pressure || Math.abs(Date.parse(reading.timestamp) - pressure.t) > MAX_AGE_MS) return reading;
    return toPercent(reading, pressure.kpa);
  }
}

/** For a whole session at once: uses the node's nearest pressure in time.
 * `readings` must be in time order, as both backends return them. */
export function withO2Percent<T extends MinimalReading>(readings: T[]): T[] {
  if (!readings.some(isPartialPressure)) return readings;

  const byNode = new Map<string, { t: number; kpa: number }[]>();
  for (const reading of readings) {
    if (!isUsablePressure(reading)) continue;
    const list = byNode.get(reading.node_id) ?? [];
    list.push({ t: Date.parse(reading.timestamp), kpa: reading.value });
    byNode.set(reading.node_id, list);
  }

  // Both lists are in time order, so each node's position only moves forward.
  const positions = new Map<string, number>();
  return readings.map((reading) => {
    if (!isPartialPressure(reading)) return reading;
    const list = byNode.get(reading.node_id);
    if (!list) return reading;
    const t = Date.parse(reading.timestamp);
    let i = positions.get(reading.node_id) ?? 0;
    while (i + 1 < list.length && Math.abs(list[i + 1].t - t) <= Math.abs(list[i].t - t)) i++;
    positions.set(reading.node_id, i);
    return Math.abs(list[i].t - t) <= MAX_AGE_MS ? toPercent(reading, list[i].kpa) : reading;
  });
}
