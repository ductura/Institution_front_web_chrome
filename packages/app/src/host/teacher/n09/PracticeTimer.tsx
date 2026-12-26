"use client";

import { useEffect, useRef, useState } from "react";
import { clock, REHEARSAL_MINUTES } from "../../editor/mentor/defense-rehearsal-model";
import { practiceTimerMessages as t } from "./practice-timer.messages.hr";
import styles from "./PracticeTimer.module.css";

const minute = 60_000;

export function PracticeTimer() {
  const [minutes, setMinutes] = useState<number>(REHEARSAL_MINUTES[0]);
  const [left, setLeft] = useState(minutes * minute);
  const [deadline, setDeadline] = useState<number | null>(null);
  const running = deadline !== null;
  const toggleButton = useRef<HTMLButtonElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);

  function updateRemaining(end: number) {
    const remaining = Math.max(0, end - performance.now());
    // Move focus before disabling Pause, including a press between expiry and the next tick.
    if (remaining === 0) {
      if (document.activeElement === toggleButton.current) resetButton.current?.focus();
      setDeadline(null);
    }
    setLeft(remaining);
  }

  // A delayed tick catches up. Pausing keeps the fraction of a second hidden by the display.
  useEffect(() => {
    if (deadline === null) return;
    const timer = window.setInterval(() => updateRemaining(deadline), 250);
    return () => window.clearInterval(timer);
  }, [deadline]);

  function toggle() {
    if (deadline === null) {
      setDeadline(performance.now() + left);
    } else {
      updateRemaining(deadline);
      setDeadline(null);
    }
  }

  function reset(duration: number) {
    setDeadline(null);
    setMinutes(duration);
    setLeft(duration * minute);
  }

  return (
    <div className={styles.practice}>
      <p>{t.question}</p>
      <div className={`post ${styles.row}`}>
        <label>{t.duration}{" "}
          <select value={minutes} disabled={running} onChange={event => reset(Number(event.currentTarget.value))}>
            {REHEARSAL_MINUTES.map(m => <option key={m} value={m}>{t.minutes(m)}</option>)}
          </select>
        </label>
        <span role="timer" aria-label={t.remaining} aria-live="off">{clock(Math.ceil(left / 1000))}</span>
        <div className="izb">
          <button ref={toggleButton} type="button" disabled={left === 0} onClick={toggle}>
            {running ? t.pause : left < minutes * minute && left > 0 ? t.resume : t.start}
          </button>
          <button ref={resetButton} type="button" onClick={() => reset(minutes)}>{t.reset}</button>
        </div>
      </div>
      <div role="status">{left === 0 ? t.finished : ""}</div>
    </div>
  );
}
