import { THRESHOLDS } from "../config/thresholds";
import type { SensorType } from "../types";

export type ThresholdStatus = "ok" | "warn" | "danger" | "unknown";

/** "unknown" if `unit` isn't the one the limits are written in: a value in
 * another unit must not be judged against them. */
export function getStatus(sensorType: SensorType, value: number, unit: string): ThresholdStatus {
  const threshold = THRESHOLDS[sensorType];
  if (!threshold || unit !== threshold.unit) return "unknown";

  const [okLow, okHigh] = threshold.okRange;
  if (value >= okLow && value <= okHigh) return "ok";

  const [warnLow, warnHigh] = threshold.warnRange;
  if (value >= warnLow && value <= warnHigh) return "warn";

  return "danger";
}

export const STATUS_COLOR: Record<ThresholdStatus, string> = {
  ok: "#22c55e",
  warn: "#eab308",
  danger: "#ef4444",
  unknown: "#94a3b8",
};
