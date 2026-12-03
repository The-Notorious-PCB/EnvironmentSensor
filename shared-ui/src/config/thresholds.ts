import type { SensorType } from "../types";

export interface SensorThreshold {
  label: string;
  unit: string;
  /** Chart/gauge axis range — not a safety bound, just the display domain. */
  min: number;
  max: number;
  /** Narrowest y-axis span a line chart zooms to when fitting the data —
   * roughly the sensor's noise/accuracy, so jitter doesn't fill the chart
   * and read as a real change. */
  minSpan: number;
  /** Inclusive "safe" range — green. */
  okRange: [number, number];
  /** Inclusive range beyond okRange that's still tolerable — yellow.
   * Anything outside this range is red. */
  warnRange: [number, number];
}

/**
 * Single source of truth for alert coloring across every UI that renders
 * sensor data (the laptop dashboard's live/playback views, and the
 * website's live/history views). The ground box's own alarm
 * (GroundBox/firmware/lib/ground_box/safety_limits.h) trips exactly where
 * CO2 and O2 turn red here: change both together.
 *
 * Where the numbers come from (checked 2026-12-02; NASA = NASA-STD-3001
 * Volume 2 Rev F):
 *
 * CO2, ppm
 *   green to 3900   NASA [V2 6004]: 3 mmHg, 1-hour average, in a habitat.
 *                   That's 3947 ppm at sea level, and more at altitude, so
 *                   3900 is on the safe side everywhere.
 *   red from 5000   OSHA Table Z-1: 5000 ppm, 8-hour average.
 *   NASA's spacesuit limits, [V2 11039] Table 11.3-1, are looser but timed:
 *   inspired CO2 over 4 mmHg (about 5600 ppm at sea level) for 8 h a day at
 *   most, never over 15 mmHg (about 21,000 ppm). The lower limits are used
 *   because this colors single readings and doesn't track time.
 * O2, % by volume
 *   red below 19.5  OSHA 1910.134(b), oxygen deficient. OSHA applies the same
 *                   19.5 % at altitude (letter of 2007-04-02).
 *   yellow from 22  OSHA's shipyard rules call this enriched (fire risk).
 *   red above 23.5  OSHA 1910.146(b), oxygen enriched.
 * Pressure, kPa, for someone breathing ordinary air
 *   green from 75.3 8000 ft, where OSHA 1910.134 Table II ends.
 *   red below 59.5  14,000 ft, above which OSHA 1910.134 Table II requires
 *                   oxygen-enriched breathing air.
 *   green to 103    NASA [V2 6006], indefinite exposure. The 120 red line
 *                   above it is a placeholder.
 * Temperature and humidity are placeholders.
 *
 * These fit an UNPRESSURIZED suit full of ordinary air. A suit at ~29.6 kPa
 * of pure O2 needs partial-pressure limits instead (NASA [V2 6003]).
 */
export const THRESHOLDS: Record<SensorType, SensorThreshold> = {
  o2: {
    label: "O2",
    unit: "%",
    min: 0,
    max: 30,
    minSpan: 0.5,
    okRange: [19.5, 22],
    warnRange: [19.5, 23.5],
  },
  co2: {
    label: "CO2",
    unit: "ppm",
    min: 0,
    max: 10000,
    minSpan: 100,
    okRange: [0, 3900],
    // Up to but not including 5000, where the ground box's alarm starts.
    warnRange: [0, 4999],
  },
  temperature: {
    label: "Temperature",
    unit: "degC",
    min: -10,
    max: 50,
    minSpan: 0.5,
    okRange: [15, 30],
    warnRange: [5, 40],
  },
  humidity: {
    label: "Humidity",
    unit: "%RH",
    min: 0,
    max: 100,
    minSpan: 1,
    okRange: [20, 60],
    warnRange: [10, 80],
  },
  pressure: {
    label: "Pressure",
    unit: "kPa",
    min: 0,
    max: 150,
    minSpan: 0.1,
    okRange: [75.3, 103],
    warnRange: [59.5, 120],
  },
};

export const SENSOR_TYPES = Object.keys(THRESHOLDS) as SensorType[];
