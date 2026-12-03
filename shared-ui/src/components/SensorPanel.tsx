import { THRESHOLDS } from "../config/thresholds";
import { isFresh } from "../lib/freshness";
import type { SeriesByNode } from "../lib/groupReadings";
import { worstReading } from "../lib/worstReading";
import type { MinimalReading, SensorType } from "../types";
import { SensorGauge } from "./SensorGauge";
import { ThresholdLineChart } from "./ThresholdLineChart";

export interface SensorPanelProps {
  sensorType: SensorType;
  /** node_id -> that node's newest reading of this sensor. */
  latestByNode?: Record<string, MinimalReading>;
  seriesByNode: SeriesByNode;
  /** Whether readings are still arriving at all (useStreaming). */
  streaming: boolean;
  /** Time of the newest reading of any sensor (newestTime). */
  newest: number;
  /** Passed to ThresholdLineChart: draw the estimate lines, if any. */
  showEstimate?: boolean;
}

/** Live-view card for one sensor_type: gauge showing the node in the worst
 * state (see lib/worstReading.ts) plus a live chart of the session across all
 * nodes reporting this sensor. Used by both the laptop dashboard (fed from
 * the collector's WebSocket) and the website (fed from Supabase Realtime).
 */
export function SensorPanel({
  sensorType,
  latestByNode,
  seriesByNode,
  streaming,
  newest,
  showEstimate = true,
}: SensorPanelProps) {
  const worst = worstReading(latestByNode);
  // worstReading only compares this sensor's nodes with each other, so it
  // can't tell that all of them have stopped.
  const stale = !streaming || (worst !== undefined && !isFresh(worst.reading, newest));
  const label = THRESHOLDS[sensorType].label;

  return (
    <div className="sensor-panel">
      <h3>{label}</h3>
      {worst ? (
        <>
          <SensorGauge
            sensorType={sensorType}
            value={worst.reading.value}
            unit={worst.reading.unit}
            stale={stale}
          />
          <div className="sensor-panel-node">
            {worst.reading.node_id}
            {worst.nodeCount > 1 && ` (worst of ${worst.nodeCount})`}
          </div>
          {stale && (
            <div className="sensor-panel-silent">
              Last reading {new Date(worst.reading.timestamp).toLocaleTimeString()}
            </div>
          )}
          {!stale && worst.silentNodes.length > 0 && (
            <div className="sensor-panel-silent">No data from {worst.silentNodes.join(", ")}</div>
          )}
        </>
      ) : (
        <div className="sensor-panel-empty">No data yet</div>
      )}
      <ThresholdLineChart
        sensorType={sensorType}
        seriesByNode={seriesByNode}
        height={180}
        live
        showEstimate={showEstimate}
      />
    </div>
  );
}
