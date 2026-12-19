"use client";

import { sessionColors } from "../session-colors";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { n09Messages as m } from "./messages.hr";
import { sessionDate, type SessionSpan } from "./model";
import { clipBars, sessionRow, trackWindow, type Row } from "./session-track";
import type { SessionPiece } from "./video";
import css from "./V5Timeline.module.css";

const levels = ["Sve sesije", "Sesija", "Odsječak", "Promjene", "Oznake i legenda"];
const percent = (part: number, count: number) => (100 * part / count) + "%";

function strokes(row: Row, first: number, last: number) {
  const bins = Math.min(80, last - first + 1);
  let d = "";
  for (let i = 0; i < bins; i++) {
    const n = first + Math.floor(i * (last - first + 1) / bins);
    const length = row.sizes.get(n) ?? 0;
    if (length) d += "M" + (i + 0.5) * 100 / bins + " 20v-" + Math.min(20, 4 + Math.log2(length + 1) * 3);
  }
  return d;
}

type Props = {
  spans: readonly SessionSpan[]; pieces: ReadonlyMap<number, readonly SessionPiece[]>;
  large: ReadonlySet<number>; n: number; total: number; session: number | null;
  pause: () => void; seek: (change: number) => void; children: ReactNode;
};

export function V5Timeline({ spans, pieces, large, n, total, session, pause, seek, children }: Props) {
  const [level, setLevel] = useState(0);
  const zoom = (z: number) => setLevel(Math.max(0, Math.min(3, z)));
  const active = Math.max(0, spans.findIndex(s => s.number === session));
  const offset = level === 0 ? Math.min(Math.floor(active / 4) * 4, Math.max(0, spans.length - 4)) : active;
  const rows = useMemo(() => spans.slice(offset, offset + (level === 0 ? 4 : 1))
    .map(s => sessionRow(s, pieces.get(s.number) ?? [], large)), [spans, pieces, large, offset, level]);
  const overview = level === 0 && rows.length > 1;
  const fullBars = useMemo(() => rows.map(row => clipBars(row, row.span.first, row.span.last, overview ? 1 : 8)), [rows, overview]);
  const pointers = useRef(new Map<number, number>());
  const pinch = useRef(0);
  const dragged = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A short landscape window shows two lanes. Follow the session without scrolling the document.
    const host = grid.current;
    if (!host) return;
    const reveal = () => {
      const row = host.querySelector("button[aria-current=step]");
      if (!row || host.scrollHeight <= host.clientHeight) return;
      const bounds = host.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      if (rect.top < bounds.top) host.scrollTop += rect.top - bounds.top;
      else if (rect.bottom > bounds.bottom) host.scrollTop += rect.bottom - bounds.bottom;
    };
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [session, level, offset, spans.length]);
  const span = spans[active];
  if (!span) return children;
  const classic = level === 4;
  const { first, last } = level === 0
    ? { first: rows[0]!.span.first, last: rows.at(-1)!.span.last } : trackWindow(span, n, level);
  const length = last - first + 1;
  const progress = Math.min(length, Math.max(0, n - first + 1));
  return <>
    <div className={css.studio} data-rp-v5={classic ? undefined : ""}>
      <div className={css.controls}>
        <select aria-label="Prijeđi na sesiju" value={span.number} disabled={spans.length === 1}
          onPointerDown={pause}
          onChange={event => {
            const s = spans.find(item => item.number === Number(event.target.value));
            if (s) { seek(s.first); zoom(1); }
          }}>
          {spans.map(s => <option key={s.number} value={s.number}>{spans.length === 1 ? "Jedina sesija" : `${m.markerLabel(s.number)}, ${sessionDate(s.startedAt)}`}</option>)}
        </select>
        <select aria-label="Razina prikaza" value={level} onChange={e => setLevel(Number(e.target.value))}>
          {levels.map((text, i) => <option key={text} value={i}>{text}</option>)}
        </select>
        <button type="button" aria-label="Smanji prikaz sesije" disabled={!level} onClick={() => zoom(level - 1)}>−</button>
        <button type="button" aria-label="Povećaj prikaz sesije" disabled={level >= 3} onClick={() => zoom(level + 1)}>+</button>
      </div>
      {!classic && <>
        <input type="range" min={1} max={total} value={Math.max(n, 1)} aria-label="Pomak kroz cijeli rad"
          aria-valuetext={m.sliderValue(n, total)} onChange={e => seek(Number(e.target.value))} />
        <div ref={grid} className={css.grid}>
          <div className={css.names}>
            {rows.map(({ span: s }) => <button key={s.number} type="button" aria-current={span === s ? "step" : undefined}
              onClick={() => { seek(s.first); zoom(1); }} style={{ "--tint": sessionColors[(s.number - 1) % 4] } as CSSProperties}>
              {m.markerLabel(s.number)}<small>{sessionDate(s.startedAt)}</small>
            </button>)}
          </div>
          <div className={css.track}
            onPointerDown={e => {
              if (e.button !== 0) return;
              const points = pointers.current;
              if (!points.size) { dragged.current = false; pinch.current = 0; }
              points.set(e.pointerId, e.clientX);
              if (points.size === 2) {
                const [a, b] = Array.from(points.values());
                pinch.current = Math.abs(a! - b!);
                dragged.current = true;
              }
              (e.target as Element).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={e => {
              const points = pointers.current;
              const origin = points.get(e.pointerId);
              if (origin === undefined) return;
              if (points.size > 1) {
                points.set(e.pointerId, e.clientX);
                const [a, b] = Array.from(points.values());
                const distance = Math.abs(a! - b!);
                if (Math.abs(distance - pinch.current) > 36) {
                  zoom(level + (distance > pinch.current ? 1 : -1));
                  pointers.current.clear();
                }
              } else if (Math.abs(origin - e.clientX) > 5 && !pinch.current) {
                dragged.current = true;
                const rect = e.currentTarget.getBoundingClientRect();
                const at = first + Math.floor((e.clientX - rect.left) / Math.max(1, rect.width) * length);
                seek(Math.min(last, Math.max(first, at)));
              }
            }}
            onPointerUp={e => { pointers.current.delete(e.pointerId); if (!pointers.current.size) pinch.current = 0; }}
            onLostPointerCapture={e => { pointers.current.delete(e.pointerId); }}
            onPointerCancel={() => { pointers.current.clear(); pinch.current = 0; }}>
            {rows.map((row, i) => {
              const s = row.span;
              const a = Math.max(first, s.first), b = Math.min(last, s.last);
              return <div key={s.number} className={css.lane}>
                {(level < 2 ? fullBars[i]! : clipBars(row, a, b, 8)).map(bar => {
                  const label = m.sessionChanges(bar.start, bar.end);
                  return <button type="button" key={bar.start} title={label} aria-label={[bar.label, m.markerLabel(s.number), label].filter(Boolean).join(", ")}
                    aria-current={span === s && n >= bar.start && n <= bar.end ? "step" : undefined}
                    style={{ left: percent(bar.start - first, length), width: percent(bar.end - bar.start + 1, length), background: sessionColors[(s.number - 1) % 4] }}
                    onClick={e => { if (!dragged.current || e.detail === 0) { seek(bar.start); zoom(level + 1); } }}>
                    <span>{bar.kind === "delete" ? <del>{bar.label}</del> : bar.label || label}</span>
                    <svg aria-hidden="true" viewBox="0 0 100 20" preserveAspectRatio="none">
                      <path d={strokes(row, bar.start, bar.end)} vectorEffect="non-scaling-stroke" />
                    </svg>
                  </button>;
                })}
              </div>;
            })}
            <i aria-hidden="true" className={css.head} style={{ left: percent(progress, length) }} />
          </div>
        </div>
        <div className={css.caption}>{m.sessionChanges(first, last)}</div>
      </>}
    </div>
    <div hidden={!classic}>{children}</div>
  </>;
}
