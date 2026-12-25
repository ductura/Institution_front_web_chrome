"use client";

// The deck of the replay, copied from the approved prototype (`.dno`): the change row of a phone, one row of controls, the track
// and, when asked for, the rows of the sessions. Gold is for the play button only. The row and the track come in as slots.
import { useRef, type ReactNode, type Ref } from "react";

import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { nextSpeed, speedLabel, type Speed } from "./model";
import { KindIcon } from "./KindIcon";

/** The names of the prototype are shorter, a paragraph's place too; only a longer one is cut by the style. */
const LONG = 30;

export type DeckProps = {
  /** The change row, shown on a phone only. */
  row?: ReactNode;
  scope: string; onScope: () => void;
  n: number; total: number;
  playing: boolean; noSteps: boolean; playRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  atFirst: boolean; atLast: boolean; canStepBack: boolean; canStepForward: boolean;
  onFirst: () => void; onBack: () => void; onForward: () => void; onLast: () => void;
  speed: Speed; onSpeed: (speed: Speed) => void;
  /** The repeat of a part: whether one is on, and what opens its choice; none during the quick review. */
  repeating: boolean; onRepeat?: (() => void) | undefined;
  onSettings: () => void;
  track: ReactNode;
  /** The rows of the sessions under the track, closed until asked for; none for a record without sessions. */
  lanes?: ReactNode; lanesOpen?: boolean; onLanes?: (() => void) | undefined;
};

export function Deck(p: DeckProps) {
  const touch = useRef<{ id: number; playing: boolean } | null>(null);
  const released = useRef(-Infinity);
  const open = p.lanesOpen === true;
  return (
    <footer className="dno" role="group" aria-label={m.controlsLabel}>
      {p.row}
      <div className="kon">
        <div className="lij">
          <button type="button" className="q" data-rp-scope="" data-long={p.scope.length > LONG ? "" : undefined} aria-label={tm.scopeLabel(p.scope)} onClick={p.onScope}>
            <KindIcon name="work" /><span>{p.scope}</span>
          </button>
          <span className="broj">{m.changeWord}{" "}<b>{p.n}</b>{" od "}{p.total}</span>
        </div>
        <div className="sre" role="group" aria-label={m.transportLabel}>
          <button type="button" className="q" aria-label={m.first} disabled={p.noSteps || p.atFirst} onClick={p.onFirst}>
            <KindIcon name="first" />
          </button>
          <button type="button" className="q" aria-label={m.stepBack} disabled={!p.canStepBack} onClick={p.onBack}>
            <KindIcon name="back" />
          </button>
          <button ref={p.playRef} type="button" className="igraj" data-play aria-pressed={p.playing} aria-label={p.playing ? m.stop : m.play}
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
            <KindIcon name={p.playing ? "pause" : "play"} />
          </button>
          <button type="button" className="q" aria-label={m.stepForward} disabled={!p.canStepForward} onClick={p.onForward}>
            <KindIcon name="forward" />
          </button>
          <button type="button" className="q" aria-label={m.last} disabled={p.noSteps || p.atLast} onClick={p.onLast}>
            <KindIcon name="last" />
          </button>
        </div>
        <div className="des">
          {p.onLanes && <button type="button" className="q sesgumb" aria-pressed={open} aria-controls="rp-lanes" onClick={p.onLanes}>
            <KindIcon name="sessions" /><span>{tm.lanes}</span>
          </button>}
          {p.onRepeat && <button type="button" className="q sesgumb" aria-pressed={p.repeating} aria-label={tm.repeatTitle} title={tm.repeatTitle} onClick={p.onRepeat}>
            <KindIcon name="repeat" />
          </button>}
          <button type="button" className="q brz" aria-label={tm.speedLabel(speedLabel(p.speed).slice(0, -1))} onClick={() => p.onSpeed(nextSpeed(p.speed))}>{speedLabel(p.speed)}</button>
          <button type="button" className="q" aria-label={m.options} onClick={p.onSettings}>
            <KindIcon name="settings" />
          </button>
        </div>
      </div>
      {p.track}
      {p.lanes !== undefined && <div className={open ? "staze on" : "staze"} id="rp-lanes" role="group" aria-label={tm.lanes} hidden={!open}>{p.lanes}</div>}
    </footer>
  );
}