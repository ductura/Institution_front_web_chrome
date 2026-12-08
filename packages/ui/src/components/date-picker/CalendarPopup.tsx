"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";

import styles from "./DatePicker.module.css";
import { addMonths, formatHrDate, gridKeyTarget, inRange, monthGrid } from "./date-logic";

export type CalendarLabels = {
  /** Accessible name of the popup. */
  choose: string;
  previousMonth: string;
  nextMonth: string;
  /** Month names, January first, and weekday abbreviations, Monday first. */
  months: readonly string[];
  weekdays: readonly string[];
};

export type CalendarPopupProps = {
  id?: string;
  className?: string;
  /** The day that has focus (and decides the month shown). */
  focus: string;
  onFocusChange: (day: string) => void;
  /** Selected ISO day or "". */
  value: string;
  min?: string;
  max?: string;
  labels: CalendarLabels;
  /** Accessible name of one day; Croatian "d. M. yyyy." by default. */
  dayLabel?: (day: string) => string;
  onChoose: (day: string) => void;
  onClose: () => void;
};

/**
 * The month grid shared by DatePicker and DateTimeInput: month and arrows, a Monday-first table of day buttons,
 * arrows / PageUp / PageDown / Home / End move the day, Enter or click chooses, Escape closes. The focused day
 * takes keyboard focus when the popup opens.
 */
export function CalendarPopup({ id, className, focus, onFocusChange, value, min, max, labels, dayLabel = formatHrDate, onChoose, onClose }: CalendarPopupProps) {
  const grid = useRef<HTMLTableElement>(null);
  const focusDay = (day: string) => {
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus());
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only on opening
  useEffect(() => { focusDay(focus); }, []);

  const onGridKey = (event: KeyboardEvent<HTMLTableElement>) => {
    const target = gridKeyTarget(focus, event.key);
    if (target === null) return;
    event.preventDefault();
    onFocusChange(target);
    focusDay(target);
  };
  const onDialogKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
  };

  const [year, month] = focus.split("-").map(Number) as [number, number];
  const heading = `${labels.months[month - 1]} ${year}.`;
  return (
    <div id={id} role="dialog" aria-label={labels.choose} className={[styles.popup, className].filter(Boolean).join(" ")} onKeyDown={onDialogKey}>
      <div className={styles.nav}>
        <button type="button" className={styles.button} aria-label={labels.previousMonth} onClick={() => onFocusChange(addMonths(focus, -1))}>‹</button>
        <span aria-live="polite">{heading}</span>
        <button type="button" className={styles.button} aria-label={labels.nextMonth} onClick={() => onFocusChange(addMonths(focus, 1))}>›</button>
      </div>
      <table ref={grid} role="grid" className={styles.grid} onKeyDown={onGridKey} aria-label={heading}>
        <thead><tr>{labels.weekdays.map((d) => <th key={d} scope="col" abbr={d}>{d}</th>)}</tr></thead>
        <tbody>
          {monthGrid(year, month).map((week, w) => (
            <tr key={w}>
              {week.map((day, i) => day === null ? <td key={i} /> : (
                <td key={day}>
                  <button type="button" data-day={day} className={styles.day} tabIndex={day === focus ? 0 : -1}
                    aria-pressed={day === value} disabled={!inRange(day, min, max)} onClick={() => onChoose(day)}
                    aria-label={dayLabel(day)}>{Number(day.slice(8))}</button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
