import { useState } from "react";
import { SENSOR_TYPES, SensorPanel, SuitView, ViewTabs, type LiveTab } from "shared-ui";
import { useLiveReadings } from "../hooks/useLiveReadings";

export function LiveView() {
  const { latest, history, connected, lastArrival } = useLiveReadings();
  const [tab, setTab] = useState<LiveTab>("charts");

  return (
    <div>
      <div className="connection-status">
        <span className={`status-dot ${connected ? "status-dot-ok" : "status-dot-down"}`} />
        {connected ? "Live" : "Disconnected — retrying…"}
      </div>
      <ViewTabs value={tab} onChange={setTab} />
      {tab === "suit" ? (
        <SuitView latest={latest} history={history} lastArrival={lastArrival} />
      ) : (
        <div className="sensor-grid">
          {SENSOR_TYPES.map((sensorType) => (
            <SensorPanel
              key={sensorType}
              sensorType={sensorType}
              latestByNode={latest[sensorType]}
              seriesByNode={history[sensorType] ?? {}}
            />
          ))}
        </div>
      )}
    </div>
  );
}
