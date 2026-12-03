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
 * Where the numbers come from (checked 2026-12-02, temperature and humidity
 * 2026-12-03 on NASA's web edition; NASA = NASA-STD-3001 Volume 2 Rev F):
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
 * Temperature, degC
 *   green 18 to 27  NASA [V2 6012], the span of its cabin crew-health limits.
 *                   Those exclude suited crew, but NASA's suited humidity
 *                   limits below assume this range.
 *   red below 15    NASA [V2 9102]/[V2 9103]: where bare skin leaves the
 *                   range that needs no controls.
 *   red above 40    Team's choice, stricter than NASA's 43 for bare skin
 *                   (same table): air this hot heats the whole body.
 * Humidity, %RH
 *   green 25 to 75  NASA [V2 11031] Table 11.2-1, suited, no time limit.
 *   red below 5     Same table: its shortest time limit, 1 h (5 to 15: 2 h,
 *                   15 to 25: 8 h). Dry room air in Colorado is often 10 to
 *                   20, which is yellow.
 *   red above 95    NASA [V2 6011] Table 6.2-2: the shortest time limit, 8 h.
 *                   It is for post-landing; NASA sets no suited high limit.
 * NASA's humidity limits are averages over time; single readings are colored.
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
    okRange: [18, 27],
    warnRange: [15, 40],
  },
  humidity: {
    label: "Humidity",
    unit: "%RH",
    min: 0,
    max: 100,
    minSpan: 1,
    okRange: [25, 75],
    warnRange: [5, 95],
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
