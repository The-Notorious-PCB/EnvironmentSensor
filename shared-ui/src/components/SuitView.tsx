import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { SENSOR_TYPES, THRESHOLDS } from "../config/thresholds";
import type { SeriesByNode, SeriesPoint } from "../lib/groupReadings";
import { nodeLabel, nodeStates, severityColor, SUIT_SPOTS, type NodeState } from "../lib/suitNodes";
import { getStatus } from "../lib/thresholdStatus";
import { unitLabel } from "../lib/unitLabel";
import type { LatestByNode } from "../lib/worstReading";
import type { SensorType } from "../types";
import { ChartModal } from "./ChartModal";
import { ExpandablePanel } from "./ExpandablePanel";
import { ThresholdLineChart } from "./ThresholdLineChart";

export interface SuitViewProps {
  latest: LatestByNode;
  history: Partial<Record<SensorType, SeriesByNode>>;
  /** Whether readings are still arriving (useStreaming); true in a replay. */
  streaming: boolean;
  /** Replaying a recorded session: the moment shown (ms). */
  at?: number;
  showEstimate?: boolean;
  /** Extra toolbar content for a chart's larger view. */
  controls?: ReactNode;
}

const STATUS_TEXT = { ok: "OK", warn: "Caution", danger: "Danger", unknown: "No limit for this unit" };

function nodeColor(state: NodeState | undefined): string {
  if (!state?.active) return "var(--inactive, #9a94a8)";
  // Reporting, but in a unit the limits can't judge: neither good nor bad.
  return state.severity === undefined ? "var(--series-1, #7c3aed)" : severityColor(state.severity);
}

function stateText(state: NodeState | undefined): string {
  return state?.active ? STATUS_TEXT[state.status] : "inactive";
}

/** Front view of the suit with a circle per node (lib/suitNodes.ts), colored
 * green to red by the node's worst reading, grey when it isn't reporting.
 * Choosing an active circle shows that node's own charts.
 *
 * Consuming apps must define the `.suit-*` CSS classes (see
 * shared-ui/README.md). */
export function SuitView({ latest, history, streaming, at, showEstimate = true, controls }: SuitViewProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const states = nodeStates(latest, streaming, at);
  const onSuit = new Set(SUIT_SPOTS.map((spot) => spot.nodeId));
  const others = Object.values(states).filter((state) => !onSuit.has(state.nodeId));
  const selectedState = selected ? states[selected] : undefined;

  return (
    <div className="suit-view">
      <div className="suit-card">
        <svg className="suit-drawing" viewBox="0 0 300 560" role="group" aria-label="Suit, front view">
          <SuitOutline />
          <text className="suit-side" x={22} y={150} textAnchor="middle">
            Right
          </text>
          <text className="suit-side" x={278} y={150} textAnchor="middle">
            Left
          </text>
          {SUIT_SPOTS.map((spot) => {
            const state = states[spot.nodeId];
            const active = state?.active ?? false;
            const select = () => active && setSelected(spot.nodeId);
            const label = `${spot.label} (${spot.nodeId}): ${stateText(state)}`;
            return (
              <g
                key={spot.nodeId}
                className={active ? "suit-node suit-node-active" : "suit-node"}
                role="button"
                tabIndex={active ? 0 : -1}
                aria-label={label}
                aria-disabled={!active}
                aria-pressed={selected === spot.nodeId}
                onClick={select}
                onKeyDown={(event: KeyboardEvent) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  select();
                }}
              >
                <title>{label}</title>
                <circle cx={spot.x} cy={spot.y} r={22} fill="transparent" />
                {selected === spot.nodeId && <circle className="suit-node-ring" cx={spot.x} cy={spot.y} r={18} />}
                <circle
                  className="suit-node-dot"
                  cx={spot.x}
                  cy={spot.y}
                  r={13}
                  fill={nodeColor(state)}
                  strokeDasharray={state?.silentSensors.length ? "4 3" : undefined}
                />
                {active && state.status === "danger" && (
                  <text className="suit-node-mark" x={spot.x} y={spot.y} textAnchor="middle" dominantBaseline="central">
                    !
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="suit-legend">
          <span>Safe</span>
          <span
            className="suit-legend-scale"
            style={{ background: `linear-gradient(to right, ${[0, 0.5, 1].map(severityColor).join(", ")})` }}
          />
          <span>Danger</span>
          <span className="suit-legend-dot" style={{ background: "var(--inactive, #9a94a8)" }} />
          <span>Inactive</span>
        </div>

        {others.length > 0 && (
          <div className="suit-others">
            <span>Not on the suit:</span>
            {others.map((state) => (
              <button
                key={state.nodeId}
                type="button"
                className="suit-other"
                disabled={!state.active}
                aria-pressed={selected === state.nodeId}
                title={`${state.nodeId}: ${stateText(state)}`}
                onClick={() => setSelected(state.nodeId)}
              >
                <span className="suit-legend-dot" style={{ background: nodeColor(state) }} />
                {state.nodeId}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="suit-detail">
        {selectedState ? (
          <NodeDetail
            key={selectedState.nodeId}
            state={selectedState}
            history={history}
            at={at}
            showEstimate={showEstimate}
            controls={controls}
          />
        ) : (
          <p className="suit-hint">
            {Object.values(states).some((state) => state.active)
              ? "Choose a colored circle to see that sensor's charts."
              : at !== undefined
                ? "No sensors were reporting at this moment."
                : "No sensors are reporting. Circles light up as readings arrive."}
          </p>
        )}
      </div>
    </div>
  );
}

function NodeDetail({
  state,
  history,
  at,
  showEstimate,
  controls,
}: Pick<SuitViewProps, "history" | "at" | "controls"> & { state: NodeState; showEstimate: boolean }) {
  const [expanded, setExpanded] = useState<SensorType | null>(null);
  const label = nodeLabel(state.nodeId);
  const sensors = SENSOR_TYPES.filter((type) => state.readings.some((r) => r.sensor_type === type));

  const title = (type: SensorType) => {
    const reading = state.readings.find((r) => r.sensor_type === type)!;
    const current = state.active && !state.silentSensors.includes(type);
    return (
      <>
        {THRESHOLDS[type].label}{" "}
        <span className="suit-reading">
          {reading.value.toFixed(1)} {unitLabel(reading.unit)} ·{" "}
          {current ? STATUS_TEXT[getStatus(type, reading.value, reading.unit)] : "no current data"}
        </span>
      </>
    );
  };
  const chart = (type: SensorType, height: number | `${number}%`) => (
    <NodeChart
      sensorType={type}
      nodeId={state.nodeId}
      series={history[type]?.[state.nodeId]}
      height={height}
      at={at}
      showEstimate={showEstimate}
    />
  );

  return (
    <>
      <h3>
        <span className="suit-legend-dot" style={{ background: nodeColor(state) }} /> {label}
        {label !== state.nodeId && <span className="suit-detail-id"> {state.nodeId}</span>}
      </h3>
      {!state.active && (
        <p className="sensor-panel-silent">
          {at === undefined ? "This sensor has stopped reporting." : "This sensor wasn't reporting at this moment."}
        </p>
      )}
      {state.silentSensors.length > 0 && (
        <p className="sensor-panel-silent">
          No data from {state.silentSensors.map((type) => THRESHOLDS[type].label).join(", ")}
        </p>
      )}
      <div className="suit-charts">
        {sensors.map((type) => (
          <ExpandablePanel
            key={type}
            label={`${label} ${THRESHOLDS[type].label}`}
            onExpand={() => setExpanded(type)}
          >
            <div className="sensor-panel">
              <h3>{title(type)}</h3>
              {chart(type, 180)}
            </div>
          </ExpandablePanel>
        ))}
      </div>
      {expanded && sensors.includes(expanded) && (
        <ChartModal
          title={
            <>
              {label}: {title(expanded)}
            </>
          }
          controls={controls}
          onClose={() => setExpanded(null)}
        >
          {chart(expanded, "100%")}
        </ChartModal>
      )}
    </>
  );
}

/** One node's chart. Kept apart so the series object stays the same between
 * renders, and the chart's data isn't rebuilt each time. */
function NodeChart({
  sensorType,
  nodeId,
  series,
  height,
  at,
  showEstimate,
}: {
  sensorType: SensorType;
  nodeId: string;
  series: SeriesPoint[] | undefined;
  height: number | `${number}%`;
  at?: number;
  showEstimate: boolean;
}) {
  const seriesByNode = useMemo(() => ({ [nodeId]: series ?? [] }), [nodeId, series]);
  return (
    <ThresholdLineChart
      sensorType={sensorType}
      seriesByNode={seriesByNode}
      height={height}
      showEstimate={showEstimate}
      live={at === undefined}
      markerTime={at}
    />
  );
}

const TORSO = "M104 128 Q150 112 196 128 L206 150 L196 290 Q150 304 104 290 L94 150 Z";
const LIMBS = [
  "M106 150 L68 226 L48 306",
  "M194 150 L232 226 L252 306",
  "M126 290 L120 392 L115 500",
  "M174 290 L180 392 L185 500",
];

/** Drawn twice, wider in the outline color and then narrower in the fill
 * color, which leaves one clean outline around the whole suit. */
function SuitOutline() {
  const layer = (color: string, grow: number) => (
    <g stroke={color} fill={color} strokeLinecap="round" strokeLinejoin="round">
      {LIMBS.map((d) => (
        <path key={d} d={d} fill="none" strokeWidth={44 + 2 * grow} />
      ))}
      <path d={TORSO} strokeWidth={2 * grow} />
      <circle cx={150} cy={72} r={50} strokeWidth={2 * grow} />
      <ellipse cx={108} cy={522} rx={30} ry={16} strokeWidth={2 * grow} />
      <ellipse cx={192} cy={522} rx={30} ry={16} strokeWidth={2 * grow} />
    </g>
  );
  return (
    <g aria-hidden="true">
      {layer("var(--suit-line, #7c3aed)", 3)}
      {layer("var(--suit-fill, #efe9fd)", 0)}
      <ellipse className="suit-visor" cx={150} cy={74} rx={38} ry={31} />
      <g className="suit-seams">
        <path d="M112 124 Q150 138 188 124" />
        <rect x={126} y={206} width={48} height={32} rx={5} />
        <path d="M134 218 H166 M134 227 H154" />
        <path d="M97 268 Q150 284 203 268" />
        <path d="M46 214 L86 234 M214 234 L254 214" />
        <path d="M29 286 L70 296 M230 296 L271 286" />
        <path d="M99 392 H141 M159 392 H201" />
        <path d="M94 488 H137 M163 488 H206" />
      </g>
    </g>
  );
}
