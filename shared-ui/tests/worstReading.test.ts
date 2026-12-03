import { describe, expect, it } from "vitest";
import type { MinimalReading, SensorType } from "../src/types";
import { worstReading } from "../src/lib/worstReading";

const UNITS: Record<SensorType, string> = { o2: "%", co2: "ppm", temperature: "degC", humidity: "%RH", pressure: "kPa" };
const r = (sensor_type: SensorType, node_id: string, value: number, s = 0, extra = {}): MinimalReading => ({
  sensor_type, node_id, value, unit: UNITS[sensor_type],
  timestamp: new Date(Date.UTC(2026, 11, 2, 12, 0, s)).toISOString(), ...extra,
});
const byNode = (...readings: MinimalReading[]) => Object.fromEntries(readings.map((x) => [x.node_id, x]));

describe("worstReading", () => {
  it("shows a dangerous chest over a normal helmet that arrived later", () => {
    const worst = worstReading(byNode(r("temperature", "chest-01", 45), r("temperature", "helmet-01", 22, 2)))!;
    expect(worst.reading.node_id).toBe("chest-01");
    expect(worst.nodeCount).toBe(2);
  });

  it("finds cold as well as hot, and the further past the limit of two bad ones", () => {
    expect(worstReading(byNode(r("temperature", "a-1", 22), r("temperature", "b-1", -5)))!.reading.node_id).toBe("b-1");
    expect(worstReading(byNode(r("co2", "a-1", 6000), r("co2", "b-1", 9000)))!.reading.node_id).toBe("b-1");
  });

  it("with everything green, shows the one closest to its limit", () => {
    expect(worstReading(byNode(r("co2", "a-1", 500), r("co2", "b-1", 2000)))!.reading.node_id).toBe("b-1");
  });

  it("doesn't hide a reading it can't judge behind a green one", () => {
    const worst = worstReading(byNode(r("o2", "a-1", 20.9), r("o2", "b-1", 17, 0, { unit: "kPa" })))!;
    expect(worst.reading.node_id).toBe("b-1");
  });

  it("lists nodes that stopped reporting instead of showing their old value", () => {
    const worst = worstReading(byNode(r("temperature", "chest-01", 45, 0), r("temperature", "helmet-01", 22, 31)))!;
    expect(worst.reading.node_id).toBe("helmet-01");
    expect(worst.silentNodes).toEqual(["chest-01"]);
  });

  it("forgets nodes from an earlier session", () => {
    const worst = worstReading(
      byNode(r("co2", "old-1", 9000, 0, { session_id: "s1" }), r("co2", "new-1", 500, 5, { session_id: "s2" })),
    )!;
    expect(worst.reading.node_id).toBe("new-1");
    expect(worst.silentNodes).toEqual([]);
  });

  it("is undefined with no readings", () => {
    expect(worstReading(undefined)).toBeUndefined();
    expect(worstReading({})).toBeUndefined();
  });
});
