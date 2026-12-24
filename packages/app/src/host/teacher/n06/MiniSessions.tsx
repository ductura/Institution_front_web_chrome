"use client";

import { sessionColors } from "../session-colors";
import { useEffect, useRef, useState } from "react";
import type { TabId } from "../../shared/work-review/tabs";
import { replayLink } from "../../shared/replay-entry/entry";
import { duration } from "../n10/model";
import type { SessionRow } from "./timeline-model";
import { workFrameMessages as m } from "./messages.hr";
import styles from "./mini-sessions.module.css";

export type SessionOrigin = "summary" | "work" | "submitted" | "review";
const size = 4;

/** The summary supplies minute spans, not keystrokes. Length shows the share of the
 * visible group's minutes. The regular marks are ruler ticks, not invented activity. */
function Clip({ offset, minutes, total, index }: {
  offset: number; minutes: number; total: number; index: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof CanvasRenderingContext2D === "undefined") return;
    function draw(node: HTMLCanvasElement) {
      const width = node.clientWidth;
      if (!width) return;
      node.width = width * 2;
      node.height = 60;
      const ctx = node.getContext("2d");
      if (!ctx) return;
      ctx.scale(2, 2);
      const span = Math.max(2, minutes * width / total);
      const left = Math.min(width - span, offset * width / total);
      ctx.fillStyle = sessionColors[index % size]!;
      ctx.fillRect(left, 0, span, 30);
      ctx.strokeStyle = "#30281988";
      ctx.strokeRect(left + 0.5, 0.5, span - 1, 29);
      ctx.fillStyle = "#30281980";
      const every = Math.max(1, Math.ceil(4 * total / width));
      for (let t = every; t < minutes; t += every) {
        const height = t % (every * 5) === 0 ? 17 : 9;
        ctx.fillRect(left + t * width / total, 30 - height, 1, height);
      }
    }
    draw(canvas);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => draw(canvas));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [offset, minutes, total, index]);
  return <canvas aria-hidden="true" ref={ref} />;
}

export default function MiniSessions({ rows, replayHref, replayOrigin, reviewTab, selected = 0 }: {
  rows: readonly SessionRow[]; replayHref: string; replayOrigin: SessionOrigin; selected?: number; reviewTab?: TabId | undefined;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const initial = Math.floor(selected / size);
  useEffect(() => setPicked(null), [initial, replayHref]);
  const strip = useRef<HTMLDivElement>(null);
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if ((replayOrigin !== "work" && replayOrigin !== "review") || !rows.length ||
        restored.current === replayHref || window.location.hash !== "#traka-sesije") return;
    const requested = new URLSearchParams(window.location.search).getAll("sesija");
    const matches = rows.filter(row => row.from === requested[0]);
    if (requested.length !== 1 || matches.length !== 1) return;
    const index = matches[0]!.index;
    const group = Math.floor(index / size);
    if ((picked ?? initial) !== group) { setPicked(group); return; }
    restored.current = replayHref;
    strip.current?.querySelector<HTMLAnchorElement>(`a[data-session="${index}"]`)?.focus();
  }, [rows, replayHref, replayOrigin, initial, picked]);
  if (rows.length === 0) return null;
  const count = Math.ceil(rows.length / size);
  const group = Math.min(count - 1, picked ?? initial);
  const visible = rows.slice(group * size, (group + 1) * size);
  const total = visible.reduce((n, r) => n + r.minutes, 0);
  return (
    <div ref={strip} className={styles.mini} role="group" aria-label={m.stripTitle}>
      <div className={styles.bar}>
        <strong>{m.stripTitle}</strong>
        {count > 1 && <select aria-label={m.stripRange} value={group} onChange={(e) => setPicked(Number(e.target.value))}>
          {Array.from({ length: count }, (_, i) =>
            <option key={i} value={i}>{m.stripGroup(i * size + 1, Math.min(rows.length, (i + 1) * size))}</option>)}
        </select>}
      </div>
      {visible.map((row, i) => (
        <a key={row.index} data-session={row.index} className={styles.lane} title={row.day + " " + row.time}
          href={replayLink(replayHref, replayOrigin, { kind: "session", at: row.from }, reviewTab)}>
          <span>{m.sessionTitle(row.index + 1)}<small>{duration(row.minutes)}</small></span>
          <Clip index={row.index} offset={visible.slice(0, i).reduce((n, r) => n + r.minutes, 0)}
            minutes={row.minutes} total={total} />
        </a>
      ))}
      <div className={styles.bar}>
        <span>{rows.length} {m.statSessions(rows.length)}</span>
        <a href={replayLink(replayHref, replayOrigin, { kind: "step", index: 0 }, reviewTab)}>{m.stripOpen} <span className={styles.arrow} aria-hidden="true" /></a>
      </div>
    </div>
  );
}
