import { useEffect, useRef, useState } from "react";
import { emptyLiveState, LiveFeed } from "shared-ui";
import type { LatestByNode, LiveState, SeriesByNode } from "shared-ui";
import { fetchSessionReadings, liveWebSocketUrl } from "../lib/api";
import type { LiveReading, SensorType } from "../types/reading";

const RECONNECT_DELAY_MS = 2000;

export interface UseLiveReadings {
  latest: LatestByNode<LiveReading>;
  history: Partial<Record<SensorType, SeriesByNode>>;
  connected: boolean;
  /** When the last reading arrived (Date.now()); null if none has. */
  lastArrival: number | null;
}

/** Connects to the collector's /ws/live endpoint, keeping each node's most
 * recent reading per sensor type and the session's history per (sensor_type,
 * node_id) for charting, including what was recorded before this page was
 * opened (LiveFeed). Reconnects with a fixed delay on drop — mirrors the
 * collector's own serial-reader reconnect philosophy: a dropped connection
 * is expected, not fatal.
 */
export function useLiveReadings(): UseLiveReadings {
  const [live, setLive] = useState<LiveState<LiveReading>>(emptyLiveState);
  const [lastArrival, setLastArrival] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    let socket: WebSocket | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    const feed = new LiveFeed<LiveReading>(fetchSessionReadings, setLive);

    function connect() {
      socket = new WebSocket(liveWebSocketUrl());

      socket.onopen = () => {
        if (cancelledRef.current) return;
        setConnected(true);
        feed.reload(); // after a dropped connection: whatever was missed
      };

      socket.onclose = () => {
        if (cancelledRef.current) return;
        setConnected(false);
        reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
      };

      socket.onerror = () => {
        socket?.close();
      };

      socket.onmessage = (event: MessageEvent<string>) => {
        let reading: LiveReading;
        try {
          reading = JSON.parse(event.data) as LiveReading;
        } catch {
          return; // malformed message — drop it, don't crash the feed
        }
        feed.push(reading);
        setLastArrival(Date.now());
      };
    }

    connect();

    return () => {
      cancelledRef.current = true;
      feed.dispose();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  return { latest: live.latest, history: live.history, connected, lastArrival };
}
