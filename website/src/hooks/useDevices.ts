import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import type { SensorArrayRow } from "../types";

// Keeps "last seen" and the active badge current while the page is open.
const REFRESH_MS = 30_000;

export interface UseDevices {
  devices: SensorArrayRow[];
  loading: boolean;
  error: string | null;
  /** Permanently deletes the device and every reading it recorded (the
   * `delete_device` RPC) and drops it from `devices`. Resolves to the
   * number of readings deleted; rejects with the RPC's error message. */
  removeDevice: (deviceId: string) => Promise<number>;
}

/** Every registered device — the site is fully public, no per-user
 * scoping (see shared/device-registration.md). RLS on `sensor_arrays`
 * still applies (see supabase/migrations), it just allows everyone.
 */
export function useDevices(): UseDevices {
  const [devices, setDevices] = useState<SensorArrayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // A refresh that was already under way would bring a removed device back.
  const removed = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    let loaded = false;

    async function load() {
      const { data, error: fetchError } = await supabase
        .from("sensor_arrays")
        .select("id, name, suit_config, status, last_seen_at, created_at")
        .order("created_at", { ascending: false });
      if (cancelled) return;
      if (fetchError) {
        // A failed refresh keeps the list already on screen.
        if (!loaded) setError(fetchError.message);
      } else {
        loaded = true;
        setError(null);
        setDevices((data ?? []).filter((device) => !removed.current.has(device.id)));
      }
      setLoading(false);
    }

    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const removeDevice = useCallback(async (deviceId: string): Promise<number> => {
    // Open to anyone, no login (supabase/migrations/20261113150000_delete_device.sql);
    // the device list confirms first.
    const { data, error: rpcError } = await supabase.rpc("delete_device", { p_device_id: deviceId });
    if (rpcError) throw new Error(rpcError.message);
    removed.current.add(deviceId);
    setDevices((current) => current.filter((device) => device.id !== deviceId));
    return (data as number | null) ?? 0;
  }, []);

  return { devices, loading, error, removeDevice };
}
