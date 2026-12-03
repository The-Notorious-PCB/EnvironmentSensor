import { useEffect, useRef, useState } from "react";
import { THRESHOLDS } from "../config/thresholds";
import { currentDangers, useStreaming } from "../lib/freshness";
import { nodeLabel } from "../lib/suitNodes";
import { unitLabel } from "../lib/unitLabel";
import type { LatestByNode } from "../lib/worstReading";

const BEEP_EVERY_MS = 2000;

function beep(audio: AudioContext) {
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0.25, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.4);
}

export interface DangerAlertProps {
  latest: LatestByNode;
  /** When the last reading arrived (Date.now()); null if none has. */
  lastArrival: number | null;
}

/** Banner naming every sensor whose last reading is in the red, with an
 * optional repeating beep. Sound starts off on every visit: browsers only
 * allow it after a click, so a remembered "on" could be silent without
 * anyone knowing.
 *
 * Consuming apps must define the `.danger-*` CSS classes (see
 * shared-ui/README.md). */
export function DangerAlert({ latest, lastArrival }: DangerAlertProps) {
  const dangers = currentDangers(latest, useStreaming(lastArrival));
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const alarming = dangers.length > 0;

  useEffect(() => {
    if (!alarming || !sound || !audio.current) return;
    const context = audio.current;
    beep(context);
    const timer = setInterval(() => beep(context), BEEP_EVERY_MS);
    return () => clearInterval(timer);
  }, [alarming, sound]);

  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );

  function toggleSound() {
    if (!sound) {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      beep(audio.current); // so you hear that it works
    }
    setSound(!sound);
  }

  const names = dangers.map(
    ({ reading }) => `${nodeLabel(reading.node_id)} ${THRESHOLDS[reading.sensor_type].label}`,
  );
  return (
    <div className={alarming ? "danger-alert danger-alert-on" : "danger-alert"}>
      {/* Announced when the list of sensors changes, not on every new value. */}
      <div role="alert" className="danger-announce">
        {alarming ? `Danger: ${names.join(", ")}` : ""}
      </div>
      {alarming && (
        <div className="danger-list" aria-hidden="true">
          <strong>Danger</strong>
          {dangers.map(({ reading, silent }, i) => (
            <span key={`${reading.node_id}|${reading.sensor_type}`} className="danger-item">
              {names[i]}: {reading.value.toFixed(1)} {unitLabel(reading.unit)}
              {silent && " (stopped reporting)"}
            </span>
          ))}
        </div>
      )}
      <button type="button" className="danger-sound" aria-pressed={sound} onClick={toggleSound}>
        {sound ? "Alert sound: on" : "Alert sound: off"}
      </button>
    </div>
  );
}
