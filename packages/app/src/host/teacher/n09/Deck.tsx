"use client";

// The deck of the replay (REP-1, after the prototype): what is shown and where, the transport, the restart, the speed and
// the one switch; the rail and the key come in as slots, so each can be worked on apart. Gold is for the play button only.
import { useRef, type ReactNode, type Ref } from "react";

import { n09Messages as m } from "./messages.hr";
import { MODES, type PlaybackMode, SPEEDS, parseSpeed, type Speed } from "./model";
import { Glyph, PAUSE_PATH, PLAY_PATH, RESTART_PATH, SKIP_BACK_PATH, STEP_BACK_PATH } from "./icons";
import styles from "./Replay.module.css";
import deck from "./Deck.module.css";

export type DeckProps = {
  quick?: boolean;
  scope: string;
  scopePicker?: ReactNode;
  settings?: ReactNode;
  n: number; total: number;
  playing: boolean; noSteps: boolean; playRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  atFirst: boolean; atLast: boolean; canStepBack: boolean; canStepForward: boolean;
  onFirst: () => void; onBack: () => void; onForward: () => void; onLast: () => void; onRestart: () => void;
  mode: PlaybackMode; onMode: (mode: PlaybackMode) => void;
  speed: Speed; onSpeed: (speed: Speed) => void;
  pauseAtMarks: boolean; onPauseAtMarks: (on: boolean) => void;
  /** The notes above the controls and the rail under them. */
  above?: ReactNode; rail: ReactNode; foot: ReactNode;
};

export function Deck(p: DeckProps) {
  const touch = useRef<{ id: number; playing: boolean } | null>(null);
  const released = useRef(-Infinity);
  return (
    <div className={styles.bar} role="group" aria-label={m.controlsLabel}>
      {p.above}
      <div className={deck.controls}>
        <div className={deck.left}>
          <span className={deck.chip} title={p.scope}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h6" />
            </svg>
            <span>{p.scope}</span>
            {p.scopePicker}
          </span>
          {/* Reads "Promjena N / total" (m.changeOf); the word goes first so the narrow deck can drop it. */}
          <span className={deck.count}><span className={deck.label}>{m.changeWord}{" "}</span><b>{p.n}</b>{" / "}{p.total}</span>
        </div>
        <div className={deck.transport} role="group" aria-label={m.transportLabel}>
          <button type="button" className={deck.step} aria-label={m.first} title={m.first} disabled={p.noSteps || p.atFirst} onClick={p.onFirst}>
            <Glyph path={SKIP_BACK_PATH} />
          </button>
          <button type="button" className={deck.step} aria-label={m.stepBack} title={m.stepBack} disabled={!p.canStepBack} onClick={p.onBack}>
            <Glyph path={STEP_BACK_PATH} />
          </button>
          <button ref={p.playRef} type="button" className={styles.play} data-play aria-pressed={p.playing} aria-label={p.playing ? m.stop : m.play}
            disabled={p.noSteps}
            onPointerDown={(e) => {
              if (e.pointerType !== "touch" || !e.isPrimary) return;
              touch.current = { id: e.pointerId, playing: p.playing };
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerCancel={() => { touch.current = null; }}
            onPointerUp={(e) => {
              const start = touch.current;
              if (!start || start.id !== e.pointerId) return;
              touch.current = null;
              released.current = performance.now();
              const b = e.currentTarget.getBoundingClientRect();
              if (e.clientX < b.left - 8 || e.clientX > b.right + 8 || e.clientY < b.top - 8 || e.clientY > b.bottom + 8) return;
              if (start.playing === p.playing) p.onToggle();
            }}
            onClick={(e) => {
              // Ignore the compatibility click after touch, preserving keyboard activation.
              if (!e.detail || performance.now() - released.current >= 700) p.onToggle();
            }}>
            <Glyph path={p.playing ? PAUSE_PATH : PLAY_PATH} size={22} />
          </button>
          <button type="button" className={deck.step} aria-label={m.stepForward} title={m.stepForward} disabled={!p.canStepForward} onClick={p.onForward}>
            <Glyph path={STEP_BACK_PATH} flip />
          </button>
          <button type="button" className={deck.step} aria-label={m.last} title={m.last} disabled={p.noSteps || p.atLast} onClick={p.onLast}>
            <Glyph path={SKIP_BACK_PATH} flip />
          </button>
        </div>
        <div className={deck.right}>
          <button type="button" className={`${deck.step} ${p.settings ? deck.restart : ""}`} aria-label={m.restart} title={m.restart} disabled={p.noSteps} onClick={p.onRestart}>
            <Glyph path={RESTART_PATH} />
          </button>
          <span className={deck.pace}>
          {!p.quick && <select className={deck.mode} aria-label={m.mode} title={m.timing} value={p.mode}
            onChange={(e) => p.onMode(MODES.find((v) => v === e.currentTarget.value) ?? "smart")}>
            {MODES.map((v) => <option key={v} value={v}>{m.modes[v]}</option>)}
          </select>}
          <select className={styles.speed} aria-label={m.speed} value={p.speed} onChange={(e) => p.onSpeed(parseSpeed(e.currentTarget.value))}>
            {SPEEDS.map((s) => <option key={s} value={s}>{`${s}x`}</option>)}
          </select>
          </span>
          {p.settings && <span className={deck.settings}>{p.settings}</span>}
          <span className={deck.divider} aria-hidden="true" />
          <label className={deck.switch}>
            <input type="checkbox" role="switch" aria-label={m.pauseAtMarks} checked={p.pauseAtMarks} onChange={(e) => p.onPauseAtMarks(e.currentTarget.checked)} />
            <span className={deck.track} aria-hidden="true" />
            <span>{m.pauseAtMarks}</span>
          </label>
        </div>
      </div>
      <div className={deck.timeline}>{p.rail}{p.foot}</div>
    </div>
  );
}
