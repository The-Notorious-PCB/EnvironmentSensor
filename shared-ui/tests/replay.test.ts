import { describe, expect, it } from "vitest";
import { currentDangers } from "../src/lib/freshness";
import { buildLive } from "../src/lib/liveState";
import { sessionSpan, snapshotAt } from "../src/lib/replay";
import { nodeStates } from "../src/lib/suitNodes";
import type { MinimalReading } from "../src/types";

const T0 = Date.UTC(2026, 0, 1);
const point = (s: number, value: number) => ({ timestamp: new Date(T0 + s * 1000).toISOString(), value, unit: "degC" });
const grouped = { temperature: { "chest-01": [point(0, 20), point(10, 45), point(100, 21)], "l-leg-01": [point(90, 22)] } };

describe("replay", () => {
  it("spans the session", () => {
    expect(sessionSpan(grouped)).toEqual([T0, T0 + 100_000]);
    expect(sessionSpan({})).toBeUndefined();
  });

  it("shows what each sensor had last reported", () => {
    expect(snapshotAt(grouped, T0 - 1)).toEqual({});
    const at10 = snapshotAt(grouped, T0 + 10_000).temperature!;
    expect(at10["chest-01"].value).toBe(45);
    expect(at10["l-leg-01"]).toBeUndefined();
    expect(snapshotAt(grouped, T0 + 100_000).temperature!["chest-01"].value).toBe(21);
  });

  it("greys a node during a gap, even if it was the only one", () => {
    const at = T0 + 60_000;
    expect(nodeStates(snapshotAt(grouped, at), true, at)["chest-01"].active).toBe(false);
    const early = T0 + 12_000;
    expect(nodeStates(snapshotAt(grouped, early), true, early)["chest-01"]).toMatchObject({
      active: true,
      status: "danger",
    });
  });
});

describe("currentDangers", () => {
  const reading = (node_id: string, value: number, s: number): MinimalReading => ({
    ...point(s, value),
    sensor_type: "temperature",
    node_id,
  });
  const latest = { temperature: { a: reading("a", 45, 100), b: reading("b", 22, 100), c: reading("c", 45, 0) } };

  const list = (streaming: boolean) => currentDangers(latest, streaming).map((d) => [d.reading.node_id, d.silent]);

  it("keeps a sensor that went silent in danger, and says so", () => {
    expect(list(true)).toEqual([
      ["a", false],
      ["c", true],
    ]);
  });

  it("doesn't cancel an alarm when all readings stop", () => {
    expect(list(false)).toEqual([
      ["a", true],
      ["c", true],
    ]);
  });
});

describe("buildLive", () => {
  it("thins a long session but keeps its spike and its newest reading", () => {
    const entries = Array.from({ length: 20_000 }, (_, s) => {
      const p = point(s, s === 777 ? 99 : 20);
      return { reading: { ...p, sensor_type: "temperature" as const, node_id: "a", session_id: "s" }, point: p };
    });
    const state = buildLive(entries);
    const series = state.history.temperature!.a;
    expect(series.length).toBeLessThan(700);
    expect(series.some((p) => p.value === 99)).toBe(true);
    expect(state.latest.temperature!.a.timestamp).toBe(entries[19_999].point.timestamp);
    expect(state.newest).toBe(T0 + 19_999_000);
  });
});
