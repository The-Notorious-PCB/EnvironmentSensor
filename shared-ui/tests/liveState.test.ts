import { describe, expect, it } from "vitest";
import { appendLive, emptyLiveState, LIVE_WINDOW_MS, type LiveState } from "../src/lib/liveState";
import type { MinimalReading } from "../src/types";

const T0 = Date.UTC(2026, 0, 1);
const reading = (s: number, value = 20, over: Partial<MinimalReading> = {}): MinimalReading => ({
  sensor_type: "temperature",
  node_id: "chest-01",
  unit: "degC",
  session_id: "s1",
  timestamp: new Date(T0 + s * 1000).toISOString(),
  value,
  ...over,
});
const add = (state: LiveState, r: MinimalReading) =>
  appendLive(state, r, { timestamp: r.timestamp, value: r.value, unit: r.unit });
const series = (state: LiveState, node = "chest-01") => state.history.temperature![node];

describe("appendLive", () => {
  it("keeps readings older than the live window", () => {
    let state = add(emptyLiveState(), reading(0));
    state = add(state, reading(LIVE_WINDOW_MS / 1000 + 60));
    expect(series(state)).toHaveLength(2);
  });

  it("thins a long session, keeping its start, its spikes and all recent points", () => {
    let state = emptyLiveState();
    for (let s = 0; s < 5000; s++) state = add(state, reading(s, s === 777 ? 99 : 20));
    const points = series(state);
    expect(points.length).toBeLessThan(700);
    expect(points[0].timestamp).toBe(reading(0).timestamp);
    expect(points.some((p) => p.value === 99)).toBe(true);
    const recent = points.filter((p) => Date.parse(p.timestamp) >= T0 + 4999_000 - LIVE_WINDOW_MS);
    expect(recent).toHaveLength(LIVE_WINDOW_MS / 1000 + 1);
    const times = points.map((p) => Date.parse(p.timestamp));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("puts a late reading in its place without replacing the newest value", () => {
    let state = add(add(emptyLiveState(), reading(0, 1)), reading(10, 3));
    state = add(state, reading(5, 2));
    expect(series(state).map((p) => p.value)).toEqual([1, 2, 3]);
    expect(state.latest.temperature!["chest-01"].value).toBe(3);
  });

  it("starts over for a newer session and ignores late readings of an older one", () => {
    let state = add(emptyLiveState(), reading(0));
    state = add(state, reading(100, 30, { session_id: "s2" }));
    expect(series(state).map((p) => p.value)).toEqual([30]);
    expect(add(state, reading(50, 1))).toBe(state);
  });

  it("ignores an unreadable timestamp", () => {
    const state = emptyLiveState();
    expect(add(state, reading(0, 1, { timestamp: "bad" }))).toBe(state);
  });
});
