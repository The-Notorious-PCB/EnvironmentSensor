import type { DeviceSessionRow } from "../types";

export function formatLastSeen(value: string | null, now: Date = new Date()): string {
  if (!value) return "never";
  const seconds = Math.round((now.getTime() - new Date(value).getTime()) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return new Date(value).toLocaleString();
}

// The collector syncs every few seconds, so this allows for a short dropout.
const ACTIVE_WITHIN_MS = 2 * 60_000;

/** Whether a device is sending data now. The stored `status` only says it is
 * registered and allowed to send, not that it does. */
export function isSending(lastSeen: string | null, now: Date = new Date()): boolean {
  return lastSeen !== null && now.getTime() - new Date(lastSeen).getTime() <= ACTIVE_WITHIN_MS;
}

export function formatSessionLabel(session: DeviceSessionRow): string {
  const started = new Date(session.start_time).toLocaleString();
  const name = session.name?.trim();
  return `${name ? `${name} — ` : ""}${started} — ${session.reading_count} readings`;
}
