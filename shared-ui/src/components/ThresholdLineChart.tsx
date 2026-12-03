import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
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
import { chartRows, liveAxis, timeAxis } from "../lib/timeAxis";
import { axisUnit, unitLabel } from "../lib/unitLabel";
import type { SensorType } from "../types";

// Categorical series colors, purple then gold, in a fixed order checked for
// colour-vision deficiency (adjacent pairs) and >= 3:1 contrast on light and
// dark chart surfaces. These are the light-surface steps; an app can swap in
// its dark-surface steps by defining --series-1..8 (see shared-ui/README.md).
const SERIES_COLORS = ["#7c3aed", "#b98900", "#0f9d74", "#eb6834", "#2a78d6", "#d9588b", "#008300", "#e34948"];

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
  /** Live view: new readings at a fixed scale on the right, older ones
   * squeezed to the left (lib/timeAxis.ts, liveAxis). */
  live?: boolean;
  /** Draws a vertical line at this time (ms): the moment being replayed. */
  markerTime?: number;
}

/** One chart per sensor_type — used by the laptop dashboard's live view
 * (the session so far) and playback view (full session timeline), and
 * by the website's live view (Realtime-fed) and history view (Supabase
 * REST-fed). Same component everywhere, different data source, so every
 * view stays visually consistent by construction. Each node_id reporting
 * this sensor gets its own line; threshold bands from config/thresholds.ts
 * are drawn as background shading rather than coloring the line itself,
 * since a single node can have multiple points at different statuses.
 *
 * The x-axis is true time, shared by all nodes (lib/timeAxis.ts), except that
 * `live` squeezes older readings to the left; the y-axis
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
  live = false,
  markerTime,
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

  const timeRows = useMemo(() => chartRows(seriesByNode), [seriesByNode]);
  const time = useMemo(() => timeAxis(timeRows), [timeRows]);
  const liveTime = useMemo(() => (live ? liveAxis(timeRows) : undefined), [live, timeRows]);
  const rows = useMemo(
    () => (liveTime ? timeRows.map((row) => ({ ...row, x: liveTime.position(row.t) })) : timeRows),
    [timeRows, liveTime],
  );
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

  // A long legend would otherwise eat the plot: about three names fit a row.
  const legendItems = nodeIds.length + estimatedNodeIds.length;
  const extraRows = Math.max(0, Math.ceil(legendItems / 3) - 1);

  return (
    <ResponsiveContainer width="100%" height={typeof height === "number" ? height + extraRows * 20 : height}>
      <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
        <XAxis
          dataKey={liveTime ? "x" : "t"}
          type="number"
          scale={liveTime ? "linear" : "time"}
          domain={liveTime ? [0, 1] : time?.domain}
          ticks={liveTime ? liveTime.ticks : time?.ticks}
          tickFormatter={liveTime ? (x: number) => formatTime(liveTime.timeAt.get(x) ?? NaN) : formatTime}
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
          labelFormatter={(label: number, items: { payload?: { t?: number } }[]) =>
            formatTime(items?.[0]?.payload?.t ?? label)
          }
          contentStyle={{
            background: "var(--surface, #fff)",
            border: "1px solid var(--border, #ccc)",
            borderRadius: 8,
            color: "var(--text, #000)",
          }}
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
        {liveTime?.split !== undefined && (
          <ReferenceArea
            x1={0}
            x2={liveTime.split}
            fill="var(--series-1, #7c3aed)"
            fillOpacity={0.1}
            label={{ value: "Earlier", position: "insideTopLeft", fontSize: 11, fill: "var(--chart-axis)" }}
          />
        )}
        {liveTime?.split !== undefined && (
          <ReferenceLine x={liveTime.split} stroke="var(--series-2, #b98900)" strokeDasharray="3 3" />
        )}
        {markerTime !== undefined && !live && (
          <ReferenceLine x={markerTime} stroke="var(--accent, #b98900)" strokeWidth={2} ifOverflow="hidden" />
        )}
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
