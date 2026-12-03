import { describe, expect, it } from "vitest";
import { nodeStates, severity, severityColor, SUIT_SPOTS } from "../src/lib/suitNodes";
import { STATUS_COLOR } from "../src/lib/thresholdStatus";
import type { MinimalReading, SensorType } from "../src/types";
import type { LatestByNode } from "../src/lib/worstReading";

const T0 = Date.UTC(2026, 0, 1);
const reading = (sensor_type: SensorType, value: number, unit: string, node_id = "helmet-01", s = 0): MinimalReading => ({
  sensor_type,
  node_id,
  value,
  unit,
  timestamp: new Date(T0 + s * 1000).toISOString(),
});
const latest = (...readings: MinimalReading[]): LatestByNode => {
  const out: LatestByNode = {};
  for (const r of readings) out[r.sensor_type] = { ...out[r.sensor_type], [r.node_id]: r };
  return out;
};

describe("SUIT_SPOTS", () => {
  it("has one head, one chest and two on each limb", () => {
    const count = (prefix: string) => SUIT_SPOTS.filter((s) => s.nodeId.startsWith(prefix)).length;
    expect(["helmet", "chest", "l-arm", "r-arm", "l-leg", "r-leg"].map(count)).toEqual([1, 1, 2, 2, 2, 2]);
  });
});

describe("severity", () => {
  it.each([
    ["co2", 400, "ppm", 0, 0.1],
    ["co2", 3900, "ppm", 0.3, 0.4],
    ["co2", 4500, "ppm", 0.5, 0.85],
    ["co2", 6000, "ppm", 1, 1],
    ["o2", 20.9, "%", 0, 0.1],
    ["o2", 19, "%", 1, 1],
    ["temperature", 16, "degC", 0.5, 0.85],
    ["temperature", 10, "degC", 1, 1],
    ["humidity", 85, "%RH", 0.5, 0.85],
    ["humidity", 11, "%RH", 0.5, 0.85],
    ["humidity", 4, "%RH", 1, 1],
  ] as [SensorType, number, string, number, number][])("%s %d %s is in range", (type, value, unit, low, high) => {
    const s = severity(reading(type, value, unit))!;
    expect(s).toBeGreaterThanOrEqual(low);
    expect(s).toBeLessThanOrEqual(high);
  });

  it("can't judge another unit", () => expect(severity(reading("o2", 20, "kPa"))).toBeUndefined());
});

describe("severityColor", () => {
  it("runs from green through yellow to red", () => {
    expect([0, 0.5, 1].map(severityColor)).toEqual([STATUS_COLOR.ok, STATUS_COLOR.warn, STATUS_COLOR.danger]);
  });
});

describe("nodeStates", () => {
  it("takes a node's worst reading", () => {
    const state = nodeStates(latest(reading("o2", 20.9, "%"), reading("co2", 6000, "ppm")), true)["helmet-01"];
    expect(state).toMatchObject({ active: true, status: "danger", severity: 1 });
  });

  it("marks a node that fell behind the others inactive", () => {
    const states = nodeStates(
      latest(reading("o2", 20.9, "%"), reading("temperature", 22, "degC", "chest-01", 60)),
      true,
    );
    expect(states["helmet-01"].active).toBe(false);
    expect(states["chest-01"].active).toBe(true);
  });

  it("names a sensor that stopped on a node that is still reporting", () => {
    const states = nodeStates(latest(reading("co2", 6000, "ppm"), reading("o2", 20.9, "%", "helmet-01", 60)), true);
    expect(states["helmet-01"]).toMatchObject({ active: true, status: "ok", silentSensors: ["co2"] });
  });

  it("marks everything inactive once nothing arrives", () => {
    expect(nodeStates(latest(reading("o2", 20.9, "%")), false)["helmet-01"].active).toBe(false);
  });
});
