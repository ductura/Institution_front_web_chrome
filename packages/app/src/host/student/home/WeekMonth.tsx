"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import look from "../look/look.module.css";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import type { Step } from "./plan";
import { addDays, adjacentActivity, adjacentMonth, longDay, shortDay, weekDays, weekdayName, weekStart } from "./week";
import { DayCard, type WeekDesk } from "./WeekDay";
import { itemsByDay, type DayItems } from "./week-items";
import styles from "./WeekPage.module.css";
import monthStyle from "./month.module.css";

const w = t.week;
const arrowStep = new Map([["ArrowLeft", -1], ["ArrowRight", 1], ["ArrowUp", -7], ["ArrowDown", 7]]);

const MARKS = 3;
/** The day in small: a sheet with the course's ribbon for each deadline, a ring for each step (filled when done). */
function Marks({ items: { deadlines, steps }, desk }: { items: DayItems; desk: WeekDesk }) {
  const marks = [
    ...deadlines.map(({ row }) => (
      <svg key={row.id} viewBox="0 0 15 20" data-mark="deadline" data-slot={desk.slots.get(row.course)}>
        <path className={monthStyle.sheet} d="M.5 0H11.500L15 3.500V19.500a.5.5 0 0 1-.5.5H.5a.5.5 0 0 1-.5-.5V.5A.5.5 0 0 1 .5 0Z" />
        <path className={monthStyle.ribbon} d="M2.500-1h3v6.500L4 4.300 2.500 5.500Z" />
        <path className={monthStyle.lines} d="M3 9.500h9M3 12.500h9M3 15.500h5" />
      </svg>
    )),
    ...steps.map(({ row, step }) => <i key={`${row.id}:${step.id}`} data-mark="step" data-done={step.done || undefined} />),
  ];
  if (marks.length === 0) return null;
  const rest = marks.length - MARKS;
  return <span aria-hidden="true" className={monthStyle.marks} data-count={marks.length}>{marks.slice(0, MARKS)}{rest > 0 ? <em>+{rest}</em> : null}</span>;
}

/** The month of the calendar view: its name and arrows go beside the page's title, the grid and the chosen day below. */
export function useMonth({ rows, plans, selected, select, desk, shown }: {
  readonly rows: readonly TaskRow[]; readonly plans: ReadonlyMap<string, readonly Step[]>;
  readonly selected: string; readonly select: (day: string) => void; readonly desk: WeekDesk; readonly shown: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  // Navigation keys may preview another month without changing the saved selection.
  const [cursor, setCursor] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const agenda = useRef<HTMLOListElement>(null);
  const cursorDay = cursor ?? selected;
  useLayoutEffect(() => {
    if (cursor) grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [cursor]);
  const first = cursorDay.slice(0, 7) + "-01";
  const next = addDays(first, 31).slice(0, 7) + "-01";
  // Hover should not convert every task to a Zagreb date again.
  const entries = useMemo(() => {
    if (!shown) return [];
    const days = Array.from({ length: Number(addDays(next, -1).slice(-2)) }, (_, i) => addDays(first, i));
    return itemsByDay(days, rows, plans);
  }, [first, next, rows, plans, shown]);
  const active = entries.find(item => item.day === preview) ?? entries.find(item => item.day === cursorDay);
  const previousMonth = addDays(first, -1).slice(0, 7) + "-01";
  const choose = (day: string, reveal = false, shortcut = false) => {
    setPreview(null);
    setCursor(null);
    select(day);
    // Keep the selected date and the first task together. Do not scroll during
    // previews, keyboard navigation, swipes or history restoration.
    if (shortcut || (reveal && window.innerWidth <= 640)) {
      requestAnimationFrame(() => {
        const list = agenda.current;
        if (!list?.querySelector(`#mt-${day}`)) return;
        if (shortcut && !reveal) list.querySelector<HTMLElement>(`#mt-${day}`)?.focus({ preventScroll: true });
        const row = list.querySelector("li li") ?? list;
        const height = window.visualViewport?.height ?? window.innerHeight;
        if (row.getBoundingClientRect().bottom > height - 12) {
          list.scrollIntoView?.({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      });
    }
  };
  // Hover and keyboard previews must not change the destinations under a person's pointer.
  const { previous, next: upcoming } = useMemo(() => adjacentActivity(selected, rows, plans), [selected, rows, plans]);
  const jump = (day: string | null, label: string) => (
    <button type="button" className={look.link} aria-disabled={!day}
      aria-label={day ? `${label}: ${longDay(day)}` : label}
      onClick={event => { if (day) choose(day, event.detail > 0); }}>
      {label}{day && <>, {shortDay(day)}</>}
    </button>
  );
  const offset = weekDays(weekStart(first)).indexOf(first);
  const title = new Intl.DateTimeFormat("hr", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(first));
  const body = (
    <div className={monthStyle.desk}>
      <div>
      <div ref={grid} className={monthStyle.month} onPointerLeave={() => setPreview(null)}
        onPointerDown={event => {
          swiped.current = false;
          // Leave screen-edge navigation, mouse clicks and multi-touch zoom alone.
          touch.current = event.pointerType === "touch" && event.isPrimary && event.clientX > 24 && event.clientX < window.innerWidth - 24
            ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
        }}
        onPointerCancel={() => { touch.current = null; }}
        onPointerUp={event => {
          const start = touch.current;
          touch.current = null;
          if (!start || start.id !== event.pointerId) return;
          const dx = event.clientX - start.x;
          if (Math.abs(dx) < 52 || Math.abs(dx) < 1.6 * Math.abs(event.clientY - start.y)) return;
          swiped.current = true;
          choose(dx < 0 ? next : previousMonth);
        }}
        onClickCapture={event => {
          // A compatibility click following a swipe must not select the cell under the finger.
          if (swiped.current && event.detail > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
          swiped.current = false;
        }}>
        {["Pon", "Uto", "Sri", "Čet", "Pet", "Sub", "Ned"].map(d => <span key={d} className={monthStyle.name}>{d}</span>)}
        {entries.slice(0, offset).map(({ day }) => <span key={"pad" + day} className={monthStyle.pad} />)}
        {entries.map(({ day, deadlines, steps }) => {
          return (
            <button key={day} type="button" aria-pressed={day === selected} aria-current={day === desk.today ? "date" : undefined}
              aria-label={`${weekdayName(day)}, ${longDay(day)} ${w.deadlines}: ${deadlines.length}. ${w.steps}: ${steps.length}.`}
              aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End PageUp PageDown Escape"
              aria-controls="month-agenda" tabIndex={day === cursorDay ? 0 : -1}
              onPointerEnter={event => { if (event.pointerType === "mouse" && window.innerWidth > 640) setPreview(day); }}
              onFocus={() => setCursor(day)}
              onBlur={event => {
                if (!grid.current?.contains(event.relatedTarget)) {
                  setCursor(current => current === day ? null : current);
                }
              }}
              onKeyDown={event => {
                if (event.altKey || event.metaKey || event.ctrlKey || (event.shiftKey && !arrowStep.has(event.key))) return;
                let target: string;
                switch (event.key) {
                  case "Escape": target = selected; break;
                  case "Home": target = weekStart(day); break;
                  case "End": target = addDays(weekStart(day), 6); break;
                  case "PageUp": target = adjacentMonth(day, -1); break;
                  case "PageDown": target = adjacentMonth(day, 1); break;
                  default: {
                    const step = arrowStep.get(event.key);
                    if (step === undefined) return;
                    target = addDays(day, step);
                  }
                }
                event.preventDefault();
                setPreview(null);
                setCursor(target);
              }}
              onClick={event => choose(day, event.detail > 0)}>
              <b>{Number(day.slice(-2))}.</b>
              <Marks items={{ day, deadlines, steps }} desk={desk} />
            </button>
          );
        })}
      </div>
      {(previous || upcoming) && (
        <div className={monthStyle.jumps} role="group" aria-label={w.busyDays} aria-controls="month-agenda">
          {jump(previous, w.earlier)}
          {jump(upcoming, w.later)}
        </div>
      )}
      </div>
      <ol ref={agenda} id="month-agenda" className={styles.agenda} aria-live="polite">
        {active && <DayCard key={active.day} items={active} desk={desk} />}
      </ol>
    </div>
  );
  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    current: selected.slice(0, 7) === desk.today.slice(0, 7),
    previous: () => choose(previousMonth),
    next: () => choose(next),
    go: (day: string, tapped: boolean) => choose(day, tapped, true),
    /** The view closes: a preview or a keyboard cursor does not outlive it. */
    reset: () => { setPreview(null); setCursor(null); },
    body,
  };
}
