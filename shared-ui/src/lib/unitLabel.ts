import type { SeriesByNode } from "./groupReadings";

/** How a stored unit is written on screen. Stored data keeps "degC". */
export function unitLabel(unit: string): string {
  return unit === "degC" ? "°C" : unit;
}

/** Unit label for a chart's y-axis: the unit(s) its points are really in, or
 * `fallback` with no points. */
export function axisUnit(seriesByNode: SeriesByNode, fallback: string): string {
  const units = new Set<string>();
  for (const series of Object.values(seriesByNode)) for (const point of series) units.add(point.unit);
  return (units.size ? [...units] : [fallback]).map(unitLabel).join(" / ");
}
