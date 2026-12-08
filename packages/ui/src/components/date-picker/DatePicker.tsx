"use client";

import { useId, useState } from "react";

import styles from "./DatePicker.module.css";
import { CalendarPopup } from "./CalendarPopup";
import { formatHrDate, inRange, parseHrDate } from "./date-logic";

export type DatePickerLabels = {
  field: string;
  /** Button that opens the calendar. */
  choose: string;
  previousMonth: string;
  nextMonth: string;
  /** Shown under the field when the typed text is not a date or is out of range. */
  invalid: string;
  /** Month names, January first, and weekday abbreviations, Monday first. */
  months: readonly string[];
  weekdays: readonly string[];
};

export type DatePickerProps = {
  /** ISO "yyyy-mm-dd" or "" for none. */
  value: string;
  onChange: (value: string) => void;
  labels: DatePickerLabels;
  min?: string;
  max?: string;
  disabled?: boolean;
  /** Day shown when there is no value; the page passes "today" so the picker stays pure. */
  today: string;
};

/** Date picker: type "d. M. yyyy." or choose in a month grid with arrows, PageUp/PageDown, Home/End, Enter and Escape. */
export function DatePicker({ value, onChange, labels, min, max, disabled = false, today }: DatePickerProps) {
  const [text, setText] = useState(formatHrDate(value));
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || today);
  const [bad, setBad] = useState(false);
  const id = useId();

  const commitText = (raw: string) => {
    if (raw.trim() === "") { setBad(false); onChange(""); return; }
    const parsed = parseHrDate(raw);
    if (parsed === null || !inRange(parsed, min, max)) { setBad(true); return; }
    setBad(false);
    setText(formatHrDate(parsed));
    setFocus(parsed);
    onChange(parsed);
  };
  const choose = (day: string) => {
    if (!inRange(day, min, max)) return;
    setText(formatHrDate(day)); setBad(false); setOpen(false); onChange(day);
  };

  return (
    <div className={styles.root}>
      <label htmlFor={id} className={styles.label}>{labels.field}</label>
      <div className={styles.row}>
        <input id={id} type="text" inputMode="numeric" className={styles.input} value={text} disabled={disabled}
          placeholder="d. M. gggg." aria-invalid={bad} aria-describedby={bad ? `${id}-err` : undefined} autoComplete="off"
          onChange={(event) => setText(event.target.value)} onBlur={(event) => commitText(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") commitText(event.currentTarget.value); }} />
        <button type="button" className={styles.button} disabled={disabled} aria-expanded={open} aria-haspopup="dialog"
          aria-label={labels.choose} onClick={() => setOpen(!open)}>▾</button>
      </div>
      {bad && <p id={`${id}-err`} className={styles.error} role="alert">{labels.invalid}</p>}
      {open && (
        <CalendarPopup focus={focus} onFocusChange={setFocus} value={value} min={min} max={max} labels={labels}
          onChoose={choose} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
