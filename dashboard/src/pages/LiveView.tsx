import { useState } from "react";
import {
  DangerAlert,
  newestTime,
  SENSOR_TYPES,
  SensorPanel,
  SuitView,
  useStreaming,
  ViewTabs,
  type LiveTab,
} from "shared-ui";
import { useLiveReadings } from "../hooks/useLiveReadings";

export function LiveView() {
  const { latest, history, connected, lastArrival } = useLiveReadings();
  const [tab, setTab] = useState<LiveTab>("charts");
  const streaming = useStreaming(lastArrival);
  const newest = newestTime(latest);

  return (
    <div>
      <div className="connection-status">
        <span className={`status-dot ${connected ? "status-dot-ok" : "status-dot-down"}`} />
        {connected ? "Live" : "Disconnected — retrying…"}
      </div>
      <DangerAlert latest={latest} lastArrival={lastArrival} />
      <ViewTabs value={tab} onChange={setTab} />
      {tab === "suit" ? (
        <SuitView latest={latest} history={history} streaming={streaming} />
      ) : (
        <div className="sensor-grid">
          {SENSOR_TYPES.map((sensorType) => (
            <SensorPanel
              key={sensorType}
              sensorType={sensorType}
              latestByNode={latest[sensorType]}
              seriesByNode={history[sensorType] ?? {}}
              streaming={streaming}
              newest={newest}
            />
          ))}
        </div>
      )}
    </div>
  );
}
