import type { MinimalReading } from "../types";
import { LiveEstimates } from "./lagEstimate";
import { appendLive, buildLive, emptyLiveState, type LiveState } from "./liveState";
import { LiveO2Percent } from "./o2Percent";

/** Turns a stream of live readings into a LiveState, and fills in what the
 * session recorded before the page was opened.
 *
 * Each app supplies `loadEarlier` (the collector's or Supabase's stored
 * readings of one session, in any order). While that loads, live readings are
 * shown as they come and also kept aside; then everything is replayed once in
 * time order, so conversions and lag estimates see the whole session. If
 * loading fails, the live readings simply carry on.
 *
 * One instance per subscription. Call dispose() when done. */
export class LiveFeed<T extends MinimalReading> {
  private state: LiveState<T> = emptyLiveState<T>();
  private o2Percent = new LiveO2Percent();
  private estimates = new LiveEstimates();
  private pending: T[] | null = null;
  private load = 0; // only the newest load counts
  private disposed = false;

  constructor(
    private readonly loadEarlier: (sessionId: string) => Promise<T[]>,
    private readonly onState: (state: LiveState<T>) => void,
  ) {}

  push(raw: T): void {
    const t = Date.parse(raw.timestamp);
    if (this.disposed || Number.isNaN(t)) return;
    const first = this.state.newest === -Infinity;
    const newSession = first || raw.session_id !== this.state.sessionId;
    if (newSession) {
      if (!first && t <= this.state.newest) return; // late reading of an older session
      this.o2Percent = new LiveO2Percent();
      this.estimates = new LiveEstimates();
    }
    const reading = this.o2Percent.convert(raw);
    this.state = appendLive(this.state, reading, this.estimates.point(reading));
    if (newSession) this.startLoading();
    this.pending?.push(raw);
    this.onState(this.state);
  }

  /** Fills in whatever was missed while the connection was down. */
  reload(): void {
    if (this.state.newest !== -Infinity) this.startLoading();
  }

  dispose(): void {
    this.disposed = true;
  }

  private startLoading(): void {
    const sessionId = this.state.sessionId;
    if (!sessionId) return;
    const load = ++this.load;
    this.pending = [];
    this.loadEarlier(sessionId)
      .then((earlier) => {
        if (this.disposed || load !== this.load) return;
        this.replay([...earlier, ...(this.pending ?? [])].filter((r) => r.session_id === sessionId));
      })
      .catch((error: unknown) => console.warn("Could not load earlier readings:", error))
      .finally(() => {
        if (load === this.load) this.pending = null;
      });
  }

  private replay(readings: T[]): void {
    const unique = new Map<string, { t: number; raw: T }>();
    for (const raw of readings) {
      const t = Date.parse(raw.timestamp);
      if (!Number.isNaN(t)) unique.set(`${raw.node_id}|${raw.sensor_type}|${t}`, { t, raw });
    }
    if (unique.size === 0) return;
    this.o2Percent = new LiveO2Percent();
    this.estimates = new LiveEstimates();
    const entries = [...unique.values()]
      .sort((a, b) => a.t - b.t)
      .map(({ raw }) => {
        const reading = this.o2Percent.convert(raw);
        return { reading, point: this.estimates.point(reading) };
      });
    this.state = buildLive(entries);
    this.onState(this.state);
  }
}
