"use client";

// The deck of the replay (REPRODUKCIJA-IZGLED-2): one row of controls, the track under it and, when asked for, a row for each
// session with its marks. Gold is for the play button only. The track, the lanes and the settings come in as slots.
import { useRef, type ReactNode, type Ref } from "react";

import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { SPEEDS, parseSpeed, type Speed } from "./model";
import { Glyph, PAUSE_PATH, PLAY_PATH, SKIP_BACK_PATH, STEP_BACK_PATH } from "./icons";
import { KindIcon } from "./KindIcon";
import styles from "./Replay.module.css";
import deck from "./Deck.module.css";

export type DeckProps = {
  scope: string;
  scopePicker?: ReactNode;
  settings?: ReactNode;
  n: number; total: number;
  playing: boolean; noSteps: boolean; playRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  atFirst: boolean; atLast: boolean; canStepBack: boolean; canStepForward: boolean;
  onFirst: () => void; onBack: () => void; onForward: () => void; onLast: () => void;
  speed: Speed; onSpeed: (speed: Speed) => void;
  /** The repeat of a part: whether one is on, and what opens its choice; none during the quick review. */
  repeating: boolean; onRepeat?: (() => void) | undefined; repeatRef?: Ref<HTMLButtonElement>;
  /** The rows of the sessions under the track, closed until asked for; with no switch given they are always there. */
  lanes: ReactNode; lanesOpen?: boolean; onLanes?: () => void;
  track: ReactNode;
};

export function Deck(p: DeckProps) {
  const touch = useRef<{ id: number; playing: boolean } | null>(null);
  const released = useRef(-Infinity);
  return (
    <div className={styles.bar} role="group" aria-label={m.controlsLabel}>
      <div className={deck.controls}>
        <div className={deck.left}>
          <span className={deck.chip} title={p.scope}>
            <KindIcon name="work" size={17} />
            <span>{p.scope}</span>
            {p.scopePicker}
          </span>
          <span className={deck.count}><span className={deck.label}>{m.changeWord}{" "}</span><b>{p.n}</b>{" od "}{p.total}</span>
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
            <Glyph path={p.playing ? PAUSE_PATH : PLAY_PATH} size={20} />
          </button>
          <button type="button" className={deck.step} aria-label={m.stepForward} title={m.stepForward} disabled={!p.canStepForward} onClick={p.onForward}>
            <Glyph path={STEP_BACK_PATH} flip />
          </button>
          <button type="button" className={deck.step} aria-label={m.last} title={m.last} disabled={p.noSteps || p.atLast} onClick={p.onLast}>
            <Glyph path={SKIP_BACK_PATH} flip />
          </button>
        </div>
        <div className={deck.right}>
          {p.onLanes && <button type="button" className={`${deck.tool} ${deck.wide}`} aria-expanded={p.lanesOpen} aria-controls="rp-lanes" title={p.lanesOpen ? tm.lanesClose : tm.lanesOpen} onClick={p.onLanes}>
            <KindIcon name="sessions" /><span>{tm.lanes}</span>
          </button>}
          {p.onRepeat && <button ref={p.repeatRef} type="button" className={`${deck.tool} ${deck.wide}`} aria-haspopup="dialog" aria-label={tm.repeatTitle} title={tm.repeatTitle}
            data-on={p.repeating ? "" : undefined} onClick={p.onRepeat}>
            <KindIcon name="repeat" />
          </button>}
          <select className={deck.speed} aria-label={m.speed} title={m.speed} value={p.speed} onChange={(e) => p.onSpeed(parseSpeed(e.currentTarget.value))}>
            {SPEEDS.map((s) => <option key={s} value={s}>{`${s}x`}</option>)}
          </select>
          {p.settings}
        </div>
      </div>
      <div className={deck.timeline}>
        {p.track}
        {/* Kept in the page while closed, so what is chosen in it stays as the reader left it. */}
        <div id="rp-lanes" className={deck.lanes} hidden={p.onLanes !== undefined && !p.lanesOpen}>{p.lanes}</div>
      </div>
    </div>
  );
}
