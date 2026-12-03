import type { ReadingRow } from "../types";
import { supabase } from "./supabaseClient";

// Supabase returns at most this many rows per request (see useSessionReadings).
const PAGE_SIZE = 1000;
// Enough for hours of a typical session, without every visitor downloading
// all of a very long one. Older readings are then missing from the chart.
const MAX_PAGES = 20;

const COLUMNS = "id, session_id, node_id, sensor_type, value, unit, timestamp, seq, device_id";

/** A session's newest readings, newest first: what a live page shows as
 * "Earlier". */
export async function fetchRecentReadings(deviceId: string, sessionId: string): Promise<ReadingRow[]> {
  const rows: ReadingRow[] = [];
  // Continues below the last id rather than at an offset: the session is
  // still growing, and new rows would shift every offset.
  let belowId: number | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    let query = supabase
      .from("readings")
      .select(COLUMNS)
      .eq("device_id", deviceId)
      .eq("session_id", sessionId)
      .order("id", { ascending: false })
      .limit(PAGE_SIZE);
    if (belowId !== undefined) query = query.lt("id", belowId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as ReadingRow[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    belowId = batch[batch.length - 1].id;
  }
  return rows;
}
