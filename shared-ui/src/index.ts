export { THRESHOLDS, SENSOR_TYPES } from "./config/thresholds";
export type { SensorThreshold } from "./config/thresholds";

export { getStatus, STATUS_COLOR } from "./lib/thresholdStatus";
export type { ThresholdStatus } from "./lib/thresholdStatus";

export { groupBySensorAndNode } from "./lib/groupReadings";
export type { SeriesPoint, SeriesByNode } from "./lib/groupReadings";

export { worstReading, SILENT_AFTER_MS } from "./lib/worstReading";
export type { LatestByNode, Worst } from "./lib/worstReading";
export { LiveO2Percent, withO2Percent } from "./lib/o2Percent";

export { appendLive, emptyLiveState, LIVE_WINDOW_MS } from "./lib/liveState";
export type { LiveState } from "./lib/liveState";
export { nodeStates, severityColor, SUIT_SPOTS } from "./lib/suitNodes";
export type { NodeState, SuitSpot } from "./lib/suitNodes";
export { unitLabel } from "./lib/unitLabel";
export { fitAxis } from "./lib/axisDomain";
export { LagEstimator, LiveEstimates, lagParamsFor, withEstimates } from "./lib/lagEstimate";
export type { LagParams, OneTauParams, TwoTauParams } from "./lib/lagEstimate";
export type { AxisFit } from "./lib/axisDomain";

export type { SensorType, MinimalReading } from "./types";

export { ThresholdLineChart } from "./components/ThresholdLineChart";
export type { ThresholdLineChartProps } from "./components/ThresholdLineChart";

export { SensorGauge } from "./components/SensorGauge";
export type { SensorGaugeProps } from "./components/SensorGauge";

export { SensorPanel } from "./components/SensorPanel";
export type { SensorPanelProps } from "./components/SensorPanel";

export { SuitView } from "./components/SuitView";
export type { SuitViewProps } from "./components/SuitView";

export { ViewTabs } from "./components/ViewTabs";
export type { LiveTab, ViewTabsProps } from "./components/ViewTabs";
