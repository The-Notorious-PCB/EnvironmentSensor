import { useEffect, useState } from "react";
import { emptyLiveState, LiveFeed } from "shared-ui";
import type { LatestByNode, LiveState, SeriesByNode, SensorType } from "shared-ui";
import { fetchRecentReadings } from "../lib/recentReadings";
import { supabase } from "../lib/supabaseClient";
import type { ReadingRow } from "../types";


export interface UseDeviceRealtime {
  latest: LatestByNode<ReadingRow>;
  history: Partial<Record<SensorType, SeriesByNode>>;
  /** True once the Realtime channel is actually subscribed — not the same
   * as "receiving data": a quiet device can be subscribed with no readings
   * yet. False also covers "still connecting" and "dropped, retrying".
   */
  connected: boolean;
  /** When the last reading arrived (Date.now()); null if none has. */
  lastArrival: number | null;
}

/** Subscribes to new `readings` rows for one device via Supabase Realtime
 * (`postgres_changes` on INSERT). This is near-real-time, not instant —
 * Realtime's own replication lag plus the collector's own sync interval
 * (3s by default, see collector/README.md) mean a reading is typically a
 * few seconds old by the time it arrives here. Label any UI built on this
 * accordingly (see LiveViewPage).
 *
 * Relies on `readings`' RLS SELECT policy also gating Realtime's
 * postgres_changes stream for the signed-in user's JWT — see
 * shared/device-registration.md.
 */
export function useDeviceRealtime(deviceId: string | undefined): UseDeviceRealtime {
  const [live, setLive] = useState<LiveState<ReadingRow>>(emptyLiveState);
  const [lastArrival, setLastArrival] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    setLive(emptyLiveState());
    setLastArrival(null);
    setConnected(false);

    if (!deviceId) return;

    // Also fills in what the session recorded before this page was opened.
    const feed = new LiveFeed<ReadingRow>((sessionId) => fetchRecentReadings(deviceId, sessionId), setLive);

    const channel = supabase
      .channel(`readings-device-${deviceId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "readings",
          filter: `device_id=eq.${deviceId}`,
        },
        (payload) => {
          feed.push(payload.new as ReadingRow);
          setLastArrival(Date.now());
        },
      )
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") feed.reload(); // after a drop: whatever was missed
      });

    return () => {
      feed.dispose();
      supabase.removeChannel(channel);
    };
  }, [deviceId]);

  return { latest: live.latest, history: live.history, connected, lastArrival };
}
