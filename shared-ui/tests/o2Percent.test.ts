import { describe, expect, it } from "vitest";
import { LiveO2Percent, withO2Percent } from "../src/lib/o2Percent";
import type { MinimalReading } from "../src/types";

const at = (s: number) => new Date(Date.UTC(2026, 11, 2, 12, 0, s)).toISOString();
const o2 = (s: number, value: number, unit = "kPa", node_id = "scd-01"): MinimalReading => ({
  sensor_type: "o2", node_id, timestamp: at(s), value, unit,
});
const pressure = (s: number, value: number, node_id = "scd-01"): MinimalReading => ({
  sensor_type: "pressure", node_id, timestamp: at(s), value, unit: "kPa",
});

describe("LiveO2Percent", () => {
  it("converts kPa with the node's own pressure: Boulder air is 20.9 %", () => {
    const live = new LiveO2Percent();
    live.convert(pressure(0, 83.3));
    const out = live.convert(o2(1, 17.41));
    expect(out.unit).toBe("%");
    expect(out.value).toBeCloseTo(20.9, 1);
  });

  it("leaves percent readings alone", () => {
    const live = new LiveO2Percent();
    live.convert(pressure(0, 83.3));
    expect(live.convert(o2(1, 20.9, "%"))).toEqual(o2(1, 20.9, "%"));
  });

  it("leaves kPa alone with no pressure, an old one, another node's, or a bad one", () => {
    const live = new LiveO2Percent();
    expect(live.convert(o2(0, 17.4)).unit).toBe("kPa");
    live.convert(pressure(0, 83.3, "other-01"));
    expect(live.convert(o2(1, 17.4)).unit).toBe("kPa");
    live.convert(pressure(1, 0));
    expect(live.convert(o2(2, 17.4)).unit).toBe("kPa");
    live.convert(pressure(2, 83.3));
    expect(live.convert(o2(63, 17.4)).unit).toBe("kPa");
  });
});

describe("withO2Percent", () => {
  it("uses the nearest pressure in time, even one that comes just after", () => {
    const out = withO2Percent([o2(0, 10), pressure(1, 50), o2(9, 10), pressure(10, 100), o2(11, 10)]);
    expect(out.filter((r) => r.sensor_type === "o2").map((r) => [r.value, r.unit])).toEqual([
      [20, "%"], [10, "%"], [10, "%"],
    ]);
  });

  it("leaves readings too far from any pressure alone", () => {
    const out = withO2Percent([pressure(0, 100), o2(61, 20)]);
    expect(out[1]).toEqual(o2(61, 20));
  });
});
