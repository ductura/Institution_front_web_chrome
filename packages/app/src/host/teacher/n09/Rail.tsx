"use client";

// The rail of the replay: the native slider over the work's changes, a thin line where each session begins, and the marks on
// it (moved out of ReplayPage, REP-1; its behaviour is as it was).
import type { CSSProperties } from "react";

import { n09Messages as m } from "./messages.hr";
import type { SessionSpan } from "./model";
import { markPercent, type VideoMark } from "./video";
import styles from "./Replay.module.css";

export function Rail({ steps, place, n, total, held, spans, marks, percent, session, onSeek }: {
  steps: readonly number[]; place: number; n: number; total: number; held: boolean;
  spans: readonly SessionSpan[]; marks: readonly VideoMark[]; percent: number; session: number | null;
  onSeek: (to: number | null) => void;
}) {
  return (
    <div className={styles.barIn}>
      {steps.length > 0 && (
        <div className={styles.track} style={{ "--pct": `${percent}%` } as CSSProperties}>
          <label htmlFor="rp-r" className="visually-hidden">{m.slider}</label>
          <input type="range" id="rp-r" min={0} max={steps.length - 1} value={place} aria-valuetext={m.sliderValue(steps[place]!, total)}
            list={spans.length > 0 ? "rp-marks" : undefined} onChange={(e) => onSeek(steps[e.currentTarget.valueAsNumber] ?? null)} />
          <div className={styles.overlay}>
            {spans.map((s) => {
              const at = markPercent(steps, steps.find((step) => step >= s.first && step <= s.last) ?? -1);
              return at === null || at === 0 ? null : <span key={`s${s.number}`} aria-hidden="true" className={styles.tick} style={{ left: `${at}%` }} />;
            })}
            {marks.length > 0 && (
              <ul className={styles.markList} aria-label={m.marksLabel}>
                {marks.map((mark) => {
                  const at = markPercent(steps, mark.index);
                  if (at === null) return null;
                  const label = (mark.kind === "paste" ? m.markPaste : m.markDelete)(mark.index, m.chars(mark.chars));
                  return (
                    // In the window every mark is the same size (Daniel 11. 12.).
                    <li key={mark.index} style={{ left: `${at}%` }}>
                      <button type="button" className={mark.kind === "paste" ? styles.markPaste : styles.markDelete} aria-label={label} title={label}
                        aria-current={mark.index === n && !held ? "step" : undefined} onClick={() => onSeek(mark.index)} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {spans.length > 0 && (
            <datalist id="rp-marks" aria-label={m.markersLabel}>
              {spans.flatMap((s) => {
                const at = steps.findIndex((step) => step >= s.first && step <= s.last);
                return at < 0 ? [] : [<option key={s.number} value={at} label={m.markerLabel(s.number)} />];
              })}
            </datalist>
          )}
        </div>
      )}
      <span className={styles.time}>{m.position(session, percent)}</span>
    </div>
  );
}
