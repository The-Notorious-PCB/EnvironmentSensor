import { describe, expect, it } from "vitest";
import { LIVE_WINDOW_MS } from "../src/lib/liveState";
import { seriesSlots } from "../src/lib/seriesColors";
import { chartRows, liveAxis, PAST_SHARE, timeAxis } from "../src/lib/timeAxis";

const at = (s: number, value = 1, estimate?: number) => ({
  timestamp: new Date(Date.UTC(2026, 0, 1) + s * 1000).toISOString(),
  value,
  unit: "degC",
  ...(estimate === undefined ? {} : { estimate }),
});
const T0 = Date.UTC(2026, 0, 1);

describe("chartRows", () => {
  it("keeps time order when one node stops early and another starts late", () => {
    const rows = chartRows({ a: [at(0), at(1)], b: [at(1), at(2), at(3)], c: [at(0.5)] });
    expect(rows.map((r) => (r.t - T0) / 1000)).toEqual([0, 0.5, 1, 2, 3]);
  });

  it("puts nodes that share a moment in one row, with units and estimates", () => {
    expect(chartRows({ a: [at(0, 5)], "b.x": [at(0, 6, 7)] })).toEqual([
      { t: T0, v0: 5, u0: "degC", v1: 6, u1: "degC", e1: 7 },
    ]);
  });

  it("orders out-of-order readings and skips unreadable timestamps", () => {
    const rows = chartRows({ a: [at(2), { timestamp: "bad", value: 1, unit: "degC" }, at(1)] });
    expect(rows.map((r) => (r.t - T0) / 1000)).toEqual([1, 2]);
  });

  it("compares timestamps by moment, not by text", () => {
    const rows = chartRows({
      a: [{ timestamp: "2026-01-01T00:00:01Z", value: 1, unit: "degC" }],
      b: [{ timestamp: "2026-01-01T00:00:01.000+00:00", value: 2, unit: "degC" }],
    });
    expect(rows).toHaveLength(1);
  });
});

describe("timeAxis", () => {
  it("has no axis without rows", () => expect(timeAxis([])).toBeUndefined());

  it("widens a single moment", () => {
    expect(timeAxis([{ t: T0 }])!.domain).toEqual([T0 - 1000, T0 + 1000]);
  });

  it.each([3, 60, 120, 3600, 86_400, 30 * 86_400])("gives a few evenly spaced ticks inside %d s", (span) => {
    const { domain, ticks } = timeAxis([{ t: T0 + 137 }, { t: T0 + 137 + span * 1000 }])!;
    expect(ticks.length).toBeGreaterThanOrEqual(1);
    expect(ticks.length).toBeLessThanOrEqual(5);
    expect(ticks.every((t) => t >= domain[0] && t <= domain[1])).toBe(true);
    expect(new Set(ticks.slice(1).map((t, i) => t - ticks[i])).size).toBeLessThanOrEqual(1);
  });
});

describe("liveAxis", () => {
  const rows = (seconds: number) => [{ t: T0 }, { t: T0 + seconds * 1000 }];
  const scale = (seconds: number) => {
    const { position } = liveAxis(rows(seconds))!;
    const end = T0 + seconds * 1000;
    return position(end) - position(end - 1000); // width of the newest second
  };

  it("has no axis without rows", () => expect(liveAxis([])).toBeUndefined());

  it("draws new readings at the same scale however long the session is", () => {
    for (const seconds of [60, 171, 172, 600, 36_000]) expect(scale(seconds)).toBeCloseTo(scale(10), 6);
  });

  it("fills from the left, then squeezes older readings into the left part", () => {
    expect(liveAxis(rows(60))!.split).toBeUndefined();
    expect(liveAxis(rows(60))!.position(T0)).toBe(0);
    const { position, split } = liveAxis(rows(3600))!;
    const end = T0 + 3600_000;
    expect(split).toBe(PAST_SHARE);
    expect(position(T0)).toBe(0);
    expect(position(end - LIVE_WINDOW_MS)).toBeCloseTo(PAST_SHARE);
    expect(position(end)).toBeCloseTo(1);
  });

  it("labels every tick with its time, inside the axis", () => {
    const { ticks, timeAt, position } = liveAxis(rows(3600))!;
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    for (const x of ticks) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(position(timeAt.get(x)!)).toBeCloseTo(x);
    }
  });
});

describe("seriesSlots", () => {
  it("keeps today's colors for up to four nodes", () => {
    expect(seriesSlots(4)).toEqual({ real: [0, 2, 4, 6], estimate: [1, 3, 5, 7] });
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("gives %d nodes a color each", (n) => {
    const { real, estimate } = seriesSlots(n);
    expect(new Set(real).size).toBe(n);
    // An estimate never takes another node's color.
    estimate.forEach((slot, i) => expect(real.filter((r, j) => j !== i && r === slot)).toEqual([]));
  });
});
