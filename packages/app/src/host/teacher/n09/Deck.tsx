"use client";

// The deck of the replay, copied from the approved prototype (`.dno`): the change row of a phone, one row of controls, the track
// and, when asked for, the rows of the sessions. Gold is for the play button only. The track, the rows and the settings come
// in as slots.
import { useRef, type ReactNode, type Ref } from "react";

import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { SPEEDS, parseSpeed, speedLabel, type Speed } from "./model";
import { KindIcon } from "./KindIcon";

export type DeckProps = {
  /** The change row, shown on a phone only. */
  row?: ReactNode;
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
  const open = p.onLanes === undefined || p.lanesOpen === true;
  return (
    <footer className="dno" role="group" aria-label={m.controlsLabel}>
      {p.row}
      <div className="kon">
        <div className="lij">
          <span className="q opseg" title={p.scope}>
            <KindIcon name="work" />
            <span>{p.scope}</span>
            {p.scopePicker}
          </span>
          <span className="broj">{m.changeWord}{" "}<b>{p.n}</b>{" od "}{p.total}</span>
        </div>
        <div className="sre" role="group" aria-label={m.transportLabel}>
          <button type="button" className="q" aria-label={m.first} title={m.first} disabled={p.noSteps || p.atFirst} onClick={p.onFirst}>
            <KindIcon name="first" />
          </button>
          <button type="button" className="q" aria-label={m.stepBack} title={m.stepBack} disabled={!p.canStepBack} onClick={p.onBack}>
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
          <button type="button" className="q" aria-label={m.stepForward} title={m.stepForward} disabled={!p.canStepForward} onClick={p.onForward}>
            <KindIcon name="forward" />
          </button>
          <button type="button" className="q" aria-label={m.last} title={m.last} disabled={p.noSteps || p.atLast} onClick={p.onLast}>
            <KindIcon name="last" />
          </button>
        </div>
        <div className="des">
          {p.onLanes && <button type="button" className="q sesgumb" aria-expanded={open} aria-controls="rp-lanes" title={open ? tm.lanesClose : tm.lanesOpen} onClick={p.onLanes}>
            <KindIcon name="sessions" /><span>{tm.lanes}</span>
          </button>}
          {p.onRepeat && <button ref={p.repeatRef} type="button" className="q sesgumb" aria-haspopup="dialog" aria-label={tm.repeatTitle} title={tm.repeatTitle}
            data-on={p.repeating ? "" : undefined} onClick={p.onRepeat}>
            <KindIcon name="repeat" />
          </button>}
          <select className="q brz" aria-label={m.speed} title={m.speed} value={p.speed} onChange={(e) => p.onSpeed(parseSpeed(e.currentTarget.value))}>
            {SPEEDS.map((s) => <option key={s} value={s}>{speedLabel(s)}</option>)}
          </select>
          {p.settings}
        </div>
      </div>
      {p.track}
      {/* Kept in the page while closed, so what is chosen in it stays as the reader left it. */}
      <div id="rp-lanes" className={open ? "staze on" : "staze"} hidden={!open}>{p.lanes}</div>
    </footer>
  );
}
