import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMemo } from "react";
import { THRESHOLDS } from "../config/thresholds";
import { fitAxis } from "../lib/axisDomain";
import type { SeriesByNode } from "../lib/groupReadings";
import { seriesSlots } from "../lib/seriesColors";
import { chartRows, timeAxis } from "../lib/timeAxis";
import { axisUnit, unitLabel } from "../lib/unitLabel";
import type { SensorType } from "../types";

// Categorical series colors, in a fixed order validated for colour-vision
// deficiency (adjacent pairs) and >= 3:1 contrast on light and dark chart
// surfaces (dataviz reference palette: blue, orange, aqua, yellow, magenta,
// green, violet, red). These are the light-surface steps; an app can swap in
// its dark-surface steps by defining --series-1..8 (see shared-ui/README.md).
const SERIES_COLORS = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];

function seriesColor(slot: number): string {
  const i = slot % SERIES_COLORS.length;
  return `var(--series-${i + 1}, ${SERIES_COLORS[i]})`;
}

function formatTime(t: number): string {
  return new Date(t).toLocaleTimeString();
}

export interface ThresholdLineChartProps {
  sensorType: SensorType;
  seriesByNode: SeriesByNode;
  /** Pixels, or a percentage of a parent that has its own height (e.g. an
   * expanded view). */
  height?: number | `${number}%`;
  /** Draw the lag-compensated estimate lines, if the data has any. */
  showEstimate?: boolean;
}

/** One chart per sensor_type — used by the laptop dashboard's live view
 * (rolling recent history) and playback view (full session timeline), and
 * by the website's live view (Realtime-fed) and history view (Supabase
 * REST-fed). Same component everywhere, different data source, so every
 * view stays visually consistent by construction. Each node_id reporting
 * this sensor gets its own line; threshold bands from config/thresholds.ts
 * are drawn as background shading rather than coloring the line itself,
 * since a single node can have multiple points at different statuses.
 *
 * The x-axis is true time, shared by all nodes (lib/timeAxis.ts); the y-axis
 * is labelled with the readings' unit.
 *
 * The y-axis fits the data (see lib/axisDomain.ts) rather than spanning the
 * sensor's whole display range, so small changes are visible; the bands are
 * clipped to whatever range is showing.
 *
 * Points carrying an `estimate` (lib/lagEstimate.ts) get a second, dashed
 * line in a different colour (see lib/seriesColors.ts): the
 * lag-compensated estimate of the true level. `showEstimate={false}` hides
 * it, and the y-axis then fits the readings alone.
 *
 * Consuming apps must define the CSS custom properties `--chart-grid` and
 * `--chart-axis` (see shared-ui/README.md).
 */
export function ThresholdLineChart({
  sensorType,
  seriesByNode,
  height = 200,
  showEstimate = true,
}: ThresholdLineChartProps) {
  const threshold = THRESHOLDS[sensorType];
  const nodeIds = Object.keys(seriesByNode);
  const estimatedNodeIds = showEstimate
    ? nodeIds.filter((id) => seriesByNode[id].some((p) => p.estimate !== undefined))
    : [];
  // Values in another unit can't be read against the limits, so no bands then.
  const judgeable = nodeIds.every((id) => seriesByNode[id].every((point) => point.unit === threshold.unit));
  const axis = useMemo(
    () =>
      fitAxis(
        nodeIds.flatMap((id) =>
          seriesByNode[id].flatMap((point) =>
            !showEstimate || point.estimate === undefined ? [point.value] : [point.value, point.estimate],
          ),
        ),
        threshold.minSpan,
        [threshold.min, threshold.max],
      ),
    [seriesByNode, threshold, showEstimate],
  );

  const rows = useMemo(() => chartRows(seriesByNode), [seriesByNode]);
  const time = useMemo(() => timeAxis(rows), [rows]);
  const yUnit = useMemo(() => axisUnit(seriesByNode, threshold.unit), [seriesByNode, threshold]);
  const slots = seriesSlots(nodeIds.length);

  const [okLow, okHigh] = threshold.okRange;
  const [warnLow, warnHigh] = threshold.warnRange;
  const bands = (
    [
      [threshold.min, warnLow, "#ef4444", 0.08],
      [warnLow, okLow, "#eab308", 0.08],
      [okLow, okHigh, "#22c55e", 0.06],
      [okHigh, warnHigh, "#eab308", 0.08],
      [warnHigh, threshold.max, "#ef4444", 0.08],
    ] as [number, number, string, number][]
  ).filter(([from, to]) => to > from); // O2 has no yellow band on its low side

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={time?.domain}
          ticks={time?.ticks}
          tickFormatter={formatTime}
          stroke="var(--chart-axis)"
          tick={{ fontSize: 11 }}
          height={42}
          label={{ value: "Time", position: "insideBottom", fontSize: 11, fill: "var(--chart-axis)" }}
        />
        <YAxis
          domain={axis.domain}
          ticks={axis.ticks.length ? axis.ticks : undefined}
          allowDataOverflow
          stroke="var(--chart-axis)"
          tick={{ fontSize: 11 }}
          width={58}
          label={{
            value: yUnit,
            angle: -90,
            position: "insideLeft",
            fontSize: 11,
            fill: "var(--chart-axis)",
            style: { textAnchor: "middle" },
          }}
        />
        <Tooltip
          labelFormatter={formatTime}
          // The tooltip box is always white, but its label inherits the page's
          // text color, which is near-white on the dark theme.
          labelStyle={{ color: "#000" }}
          formatter={(value: number, name: string, item) => [
            `${Number(value.toFixed(2))} ${unitLabel(item.payload?.[`u${String(item.dataKey).slice(1)}`] ?? threshold.unit)}`,
            name,
          ]}
        />
        {judgeable &&
          bands.map(([from, to, color, opacity]) => (
            <ReferenceArea
              key={`${from}-${to}-${color}`}
              ifOverflow="hidden"
              y1={from}
              y2={to}
              fill={color}
              fillOpacity={opacity}
            />
          ))}
        {nodeIds.map((nodeId, i) => (
          <Line
            key={nodeId}
            dataKey={`v${i}`}
            name={nodeId}
            stroke={seriesColor(slots.real[i])}
            connectNulls // other nodes' readings fall between this node's
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        ))}
        {estimatedNodeIds.map((nodeId) => (
          <Line
            key={`${nodeId}-estimate`}
            dataKey={`e${nodeIds.indexOf(nodeId)}`}
            connectNulls
            name={`${nodeId} (estimated)`}
            stroke={seriesColor(slots.estimate[nodeIds.indexOf(nodeId)])}
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            isAnimationActive={false}
          />
        ))}
        {(nodeIds.length > 1 || estimatedNodeIds.length > 0) && <Legend wrapperStyle={{ fontSize: 12 }} />}
      </LineChart>
    </ResponsiveContainer>
  );
}
