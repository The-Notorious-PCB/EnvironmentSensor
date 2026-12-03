import { useEffect, useRef, useState } from "react";
import { appendRecent, LiveEstimates, LiveO2Percent } from "shared-ui";
import type { LatestByNode, SeriesByNode } from "shared-ui";
import { liveWebSocketUrl } from "../lib/api";
import type { LiveReading, SensorType } from "../types/reading";

const RECONNECT_DELAY_MS = 2000;

export interface UseLiveReadings {
  latest: LatestByNode<LiveReading>;
  history: Partial<Record<SensorType, SeriesByNode>>;
  connected: boolean;
}

/** Connects to the collector's /ws/live endpoint, keeping each node's most
 * recent reading per sensor type and a rolling history per (sensor_type, node_id)
 * for charting. Reconnects with a fixed delay on drop — mirrors the
 * collector's own serial-reader reconnect philosophy: a dropped connection
 * is expected, not fatal.
 */
export function useLiveReadings(): UseLiveReadings {
  const [latest, setLatest] = useState<LatestByNode<LiveReading>>({});
  const [history, setHistory] = useState<Partial<Record<SensorType, SeriesByNode>>>({});
  const [connected, setConnected] = useState(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    let socket: WebSocket | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    // Estimator state lives for the whole session (across reconnects), not
    // the short chart buffer: the slow temperature model needs minutes.
    const estimates = new LiveEstimates();
    const o2Percent = new LiveO2Percent();

    function connect() {
      socket = new WebSocket(liveWebSocketUrl());

      socket.onopen = () => {
        if (!cancelledRef.current) setConnected(true);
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
          reading = o2Percent.convert(JSON.parse(event.data) as LiveReading);
        } catch {
          return; // malformed message — drop it, don't crash the feed
        }
        const point = estimates.point(reading);

        setLatest((prev) => ({
          ...prev,
          [reading.sensor_type]: { ...prev[reading.sensor_type], [reading.node_id]: reading },
        }));
        setHistory((prev) => ({
          ...prev,
          [reading.sensor_type]: appendRecent(prev[reading.sensor_type], reading.node_id, point),
        }));
      };
    }

    connect();

    return () => {
      cancelledRef.current = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  return { latest, history, connected };
}
