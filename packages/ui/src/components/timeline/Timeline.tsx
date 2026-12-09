"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { Button } from "../Button";
import { Select } from "../Select";
import { timelineMessages as t } from "./messages.hr";
import { realTimeStep, stepDelayMs, TIMELINE_SPEEDS, usableTimes } from "./playback";
import styles from "./Timeline.module.css";

export type TimelineProps = {
  /** Number of recorded changes. Position 0 is the starting state. */
  total: number;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  /**
   * Time of each change from the record, in ms (one per change, not going back). Only with it is "real time" offered;
   * without it the player goes change by change and nothing is made up.
   */
  times?: readonly number[];
};

const modeOptions = [{ value: "steps", label: t.modeSteps }, { value: "real", label: t.modeReal }];
const speedOptions = TIMELINE_SPEEDS.map((speed) => ({ value: String(speed), label: `${speed}×` }));

export function Timeline({ total, value, onChange, disabled = false, times }: TimelineProps) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1");
  const [mode, setMode] = useState("steps");
  const usable = usableTimes(times, total);
  const real = usable !== null && mode === "real";
  const current = Math.max(0, Math.min(value, total));
  const active = playing && !disabled && current < total;
  const advance = useEffectEvent(() => {
    if (!active) return;
    const next = current + 1;
    if (next >= total) setPlaying(false);
    onChange(next);
  });

  useEffect(() => {
    if (!active) {
      setPlaying(false);
      return;
    }
    const delay = real ? realTimeStep(usable, current, Number(speed)).delay : stepDelayMs(Number(speed));
    const timer = setTimeout(advance, delay);
    return () => clearTimeout(timer);
  }, [active, current, speed, total, real, usable]);

  const pause = real && active ? realTimeStep(usable, current, Number(speed)).pauseMinutes : null;

  function seek(next: number) {
    setPlaying(false);
    onChange(next);
  }

  function togglePlayback() {
    if (!active && current === total) onChange(0);
    setPlaying(!active);
  }

  if (total === 0) return <p role="status">{t.empty}</p>;

  return (
    <div className={styles.timeline} role="group" aria-label={t.label}>
      <input
        type="range"
        aria-label={t.slider}
        aria-valuetext={t.step(current, total)}
        min={0}
        max={total}
        value={current}
        disabled={disabled}
        onChange={(event) => seek(event.currentTarget.valueAsNumber)}
      />
      <div className={styles.controls}>
        <Button tone="quiet" disabled={disabled || current === 0} onClick={() => seek(current - 1)}>{t.previous}</Button>
        <Button disabled={disabled} onClick={togglePlayback}>{active ? t.pause : t.play}</Button>
        <Button tone="quiet" disabled={disabled || current === total} onClick={() => seek(current + 1)}>{t.next}</Button>
        <span>{t.step(current, total)}</span>
      </div>
      <Select label={t.speed} options={speedOptions} value={speed} disabled={disabled}
        onChange={(event) => setSpeed(event.currentTarget.value)} />
      {usable !== null && (
        <Select label={t.mode} options={modeOptions} value={mode} disabled={disabled}
          onChange={(event) => setMode(event.currentTarget.value)} />
      )}
      {pause !== null && <p role="status">{t.pauseNote(pause)}</p>}
    </div>
  );
}
