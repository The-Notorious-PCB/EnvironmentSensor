import { describe, expect, it, vi } from "vitest";
import { LiveFeed } from "../src/lib/liveFeed";
import type { LiveState } from "../src/lib/liveState";
import type { MinimalReading } from "../src/types";

const T0 = Date.UTC(2026, 0, 1);
const reading = (s: number, value: number, session_id = "s1"): MinimalReading => ({
  sensor_type: "temperature",
  node_id: "chest-01",
  unit: "degC",
  session_id,
  timestamp: new Date(T0 + s * 1000).toISOString(),
  value,
});

function setup(load: (id: string) => Promise<MinimalReading[]>) {
  let state: LiveState | undefined;
  const loader = vi.fn(load);
  const feed = new LiveFeed(loader, (s) => (state = s));
  const values = () => state!.history.temperature!["chest-01"].map((p) => p.value);
  return { feed, loader, values, latest: () => state!.latest.temperature!["chest-01"].value };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("LiveFeed", () => {
  it("fills in earlier readings, keeping what arrived meanwhile, without doubles", async () => {
    const { feed, loader, values, latest } = setup(async () => [reading(2, 3), reading(0, 1), reading(1, 2)]);
    feed.push(reading(2, 3));
    feed.push(reading(3, 4));
    expect(values()).toEqual([3, 4]); // shown at once
    await settle();
    expect(values()).toEqual([1, 2, 3, 4]);
    feed.push(reading(4, 5));
    expect(values()).toEqual([1, 2, 3, 4, 5]);
    expect(latest()).toBe(5);
    expect(loader.mock.calls).toEqual([["s1"]]);
  });

  it("carries on live if loading fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { feed, values } = setup(() => Promise.reject(new Error("offline")));
    feed.push(reading(0, 1));
    await settle();
    feed.push(reading(1, 2));
    expect(values()).toEqual([1, 2]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("starts over for a newer session, dropping the old one's late load", async () => {
    const { feed, values } = setup(async (id) => (id === "s1" ? [reading(0, 1)] : []));
    feed.push(reading(1, 2));
    feed.push(reading(10, 9, "s2"));
    feed.push(reading(2, 3)); // late, older session
    await settle();
    expect(values()).toEqual([9]);
  });

  it("fills a gap on reload", async () => {
    const stored: MinimalReading[] = [];
    const { feed, values } = setup(async () => [...stored]);
    feed.push(reading(0, 1));
    await settle();
    stored.push(reading(0, 1), reading(1, 2));
    feed.reload();
    feed.push(reading(2, 3));
    await settle();
    expect(values()).toEqual([1, 2, 3]);
  });
});
