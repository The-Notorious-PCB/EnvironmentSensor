import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { SeriesByNode } from "../lib/groupReadings";
import { thinTo } from "../lib/liveState";
import { sessionSpan, snapshotAt } from "../lib/replay";
import type { SensorType } from "../types";
import { SuitView } from "./SuitView";

const FRAME_MS = 250;
const SPEEDS = [1, 10, 60];
const MAX_POINTS = 800; // per line; the charts redraw on every frame

export interface SuitReplayProps {
  /** One session's readings, as the charts show them. */
  grouped: Partial<Record<SensorType, SeriesByNode>>;
  showEstimate?: boolean;
  controls?: ReactNode;
}

/** Suit view of a recorded session, with a slider and a play button to move
 * through time. Give it a `key` per session, so a new one starts over. */
export function SuitReplay({ grouped, showEstimate = true, controls }: SuitReplayProps) {
  const span = useMemo(() => sessionSpan(grouped), [grouped]);
  const charts = useMemo(() => {
    const out: typeof grouped = {};
    for (const [type, nodes] of Object.entries(grouped) as [SensorType, SeriesByNode][]) {
      out[type] = Object.fromEntries(Object.entries(nodes).map(([id, series]) => [id, thinTo(series, MAX_POINTS)]));
    }
    return out;
  }, [grouped]);

  const [offset, setOffset] = useState(0); // ms since the session's start
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(10);
  const length = span ? span[1] - span[0] : 0;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setOffset((o) => Math.min(o + FRAME_MS * speed, length)), FRAME_MS);
    return () => clearInterval(timer);
  }, [playing, speed, length]);

  useEffect(() => {
    if (offset >= length) setPlaying(false);
  }, [offset, length]);

  if (!span) return null;
  const at = span[0] + offset;
  const time = new Date(at).toLocaleString();

  function togglePlay() {
    if (!playing && offset >= length) setOffset(0); // play again from the start
    setPlaying(!playing);
  }

  return (
    <div>
      <div className="replay-controls">
        <button type="button" className="replay-play" onClick={togglePlay} disabled={length === 0}>
          {playing ? "Pause" : "Play"}
        </button>
        <input
          className="replay-slider"
          type="range"
          min={0}
          max={length}
          step={1000}
          value={offset}
          aria-label="Time in the session"
          aria-valuetext={time}
          onChange={(event) => setOffset(Number(event.target.value))}
        />
        <span className="replay-time">{time}</span>
        <label className="replay-speed">
          Speed{" "}
          <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
        </label>
      </div>
      <SuitView
        latest={snapshotAt(grouped, at)}
        history={charts}
        streaming
        at={at}
        showEstimate={showEstimate}
        controls={controls}
      />
    </div>
  );
}
