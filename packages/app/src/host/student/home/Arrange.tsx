"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import { inOwnOrder, moveBy, movedText, moveTo } from "./desk-extras";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import look from "../look/look.module.css";

const named = (label: string, title: string) => label.replace("{title}", title);

/**
 * STE-ZAD-2: the open tasks while the student orders them. Three ways to the same move: dragging the handle (mouse,
 * pen or finger), the arrow keys on the handle, and a button up or down on each row.
 */
export function Arrange({ rows, order, onOrder }: { rows: readonly TaskRow[]; order: readonly string[]; onOrder: (next: readonly string[]) => void }) {
  const list = inOwnOrder(rows, order);
  const [dragged, setDragged] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const refocus = useRef<HTMLElement | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const latest = useRef({ rows, order, onOrder });
  latest.current = { rows, order, onOrder };
  useEffect(() => { refocus.current?.focus(); refocus.current = null; });
  useEffect(() => () => stop.current?.(), []);

  const say = (next: readonly string[], id: string) => { latest.current.onOrder(next); setSaid(movedText(latest.current.rows, next, id) ?? ""); };
  const step = (id: string, by: -1 | 1, from: HTMLElement) => { refocus.current = from; say(moveBy(rows, order, id, by), id); };
  const keys = (id: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(id, event.key === "ArrowUp" ? -1 : 1, event.currentTarget);
  };
  const drag = (id: string) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    setDragged(id);
    const move = (at: PointerEvent) => {
      const over = document.elementFromPoint?.(at.clientX, at.clientY)?.closest<HTMLElement>("[data-arrange]")?.dataset.arrange;
      if (over === undefined || over === id) return;
      const now = latest.current;
      const index = inOwnOrder(now.rows, now.order).findIndex((row) => row.id === over);
      if (index >= 0) say(moveTo(now.rows, now.order, id, index), id);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      setDragged(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = end;
  };

  return (
    <>
      <ol className={look.arrange}>
        {list.map((row, i) => (
          <li key={row.id} data-arrange={row.id} data-dragged={dragged === row.id ? "" : undefined}>
            <button type="button" className={look.grip} aria-label={named(t.desk.handle, row.title)} onPointerDown={drag(row.id)} onKeyDown={keys(row.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" /></svg>
            </button>
            <strong>{row.title}</strong>
            <button type="button" aria-label={named(t.desk.moveUp, row.title)} disabled={i === 0} onClick={(event) => step(row.id, -1, event.currentTarget)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" /></svg>
            </button>
            <button type="button" aria-label={named(t.desk.moveDown, row.title)} disabled={i === list.length - 1} onClick={(event) => step(row.id, 1, event.currentTarget)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6 6 6-6" /></svg>
            </button>
          </li>
        ))}
      </ol>
      <p className={look.sr} role="status">{said}</p>
    </>
  );
}
