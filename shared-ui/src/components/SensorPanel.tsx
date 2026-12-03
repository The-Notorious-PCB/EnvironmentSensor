import { THRESHOLDS } from "../config/thresholds";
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
  /** Passed to ThresholdLineChart: draw the estimate lines, if any. */
  showEstimate?: boolean;
}

/** Live-view card for one sensor_type: gauge showing the node in the worst
 * state (see lib/worstReading.ts) plus a live chart of the session across all
 * nodes reporting this sensor. Used by both the laptop dashboard (fed from
 * the collector's WebSocket) and the website (fed from Supabase Realtime).
 */
export function SensorPanel({ sensorType, latestByNode, seriesByNode, showEstimate = true }: SensorPanelProps) {
  const worst = worstReading(latestByNode);
  const label = THRESHOLDS[sensorType].label;

  return (
    <div className="sensor-panel">
      <h3>{label}</h3>
      {worst ? (
        <>
          <SensorGauge sensorType={sensorType} value={worst.reading.value} unit={worst.reading.unit} />
          <div className="sensor-panel-node">
            {worst.reading.node_id}
            {worst.nodeCount > 1 && ` (worst of ${worst.nodeCount})`}
          </div>
          {worst.silentNodes.length > 0 && (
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
