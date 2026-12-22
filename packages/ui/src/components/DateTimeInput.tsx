"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type Ref } from "react";

import { zagrebWall } from "../i18n/format";
import { CalendarPopup, type CalendarLabels } from "./date-picker/CalendarPopup";
import { formatHrDate, inRange, parseHrDate } from "./date-picker/date-logic";
import styles from "./NativeInputs.module.css";
import { formatHrValue, parseHrValue, parseTime, type DateTimeKind } from "./hr-datetime";

export type DateTimeInputLabels = {
  /** Shown in the empty field. */
  placeholder: string;
  /** Read with the field: the form to type in. */
  format: string;
  /** Shown under the field when the text is not a real date or time. */
  invalid: string;
  /** Calendar of date fields; Croatian by default. */
  calendar?: CalendarLabels;
  /** Genitive month names for the full name of a day ("5. studenoga 2026."), January first. */
  monthsGenitive?: readonly string[];
};

const HR_CALENDAR: CalendarLabels = {
  choose: "Odaberite datum", previousMonth: "Prethodni mjesec", nextMonth: "Sljedeći mjesec",
  months: ["siječanj", "veljača", "ožujak", "travanj", "svibanj", "lipanj", "srpanj", "kolovoz", "rujan", "listopad", "studeni", "prosinac"],
  weekdays: ["pon", "uto", "sri", "čet", "pet", "sub", "ned"],
};
const HR_MONTHS_GENITIVE = ["siječnja", "veljače", "ožujka", "travnja", "svibnja", "lipnja", "srpnja", "kolovoza", "rujna", "listopada", "studenoga", "prosinca"];

const pad = (n: number) => String(n).padStart(2, "0");
/** Today in Zagreb: a chosen day means a day there, wherever the device is. */
const zagrebToday = () => { const d = zagrebWall(Date.now()); return d === null ? "" : `${d.year}-${pad(d.month)}-${pad(d.day)}`; };
/** The day typed so far, also when a date-time field has the date but not yet the time. */
const typedDay = (text: string) => parseHrDate(text) ?? parseHrDate(/^\s*(\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?)/.exec(text)?.[1] ?? "");

export const HR_DATE_TIME_LABELS: Record<DateTimeKind, DateTimeInputLabels> = {
  date: { placeholder: "dd. mm. gggg.", format: "Oblik: 5. 11. 2026.", invalid: "Upišite datum u obliku 5. 11. 2026." },
  time: { placeholder: "hh:mm", format: "Oblik: 14:30, 24 sata", invalid: "Upišite vrijeme u obliku 14:30 (24 sata)." },
  "datetime-local": {
    placeholder: "dd. mm. gggg. hh:mm", format: "Oblik: 5. 11. 2026. 14:30, 24 sata", invalid: "Upišite datum i vrijeme u obliku 5. 11. 2026. 14:30 (24 sata).",
  },
};

export type DateTimeInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange" | "name"> & {
  type: DateTimeKind;
  /** ISO value as the native input holds it: "yyyy-mm-dd", "hh:mm" or "yyyy-mm-ddThh:mm"; "" for none. */
  value?: string;
  defaultValue?: string;
  /** Called with a change event whose target.value is that ISO value, as the native input's was. */
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  name?: string;
  labels?: DateTimeInputLabels;
  ref?: Ref<HTMLInputElement>;
};

/**
 * Date and time as text in Croatian form ("5. 11. 2026.", "14:30", 24 h), independent of the browser language
 * (the native fields show the browser's "mm/dd/yyyy" and "10:00 AM"). What the form sends does not change: a
 * visually hidden native input of the same type carries the ISO value, its name and its change events, so
 * callers, FormData and tests keep reading `input[type=...]`. The visible field is the one that is labelled.
 */
export function DateTimeInput({
  type, value, defaultValue, onChange, name, labels = HR_DATE_TIME_LABELS[type], className, ref, id, onBlur,
  "aria-describedby": describedBy, min, max, step, disabled, ...rest
}: DateTimeInputProps) {
  const own = useId();
  const fieldId = id ?? own;
  const [held, setHeld] = useState(defaultValue ?? "");
  const iso = value ?? held;
  const [text, setText] = useState(formatHrValue(type, iso));
  const [bad, setBad] = useState(false);
  const carrier = useRef<HTMLInputElement | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const visible = useRef<HTMLInputElement | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [focusDay, setFocusDay] = useState("");
  const hasCalendar = type !== "time";
  const dayMin = typeof min === "string" ? min.slice(0, 10) : undefined;
  const dayMax = typeof max === "string" ? max.slice(0, 10) : undefined;
  const shown = useRef(iso);

  // A value changed from outside (a reset, a loaded record) is shown; our own commits already match.
  useEffect(() => {
    if (iso !== shown.current) { shown.current = iso; setText(formatHrValue(type, iso)); setBad(false); }
  }, [iso, type]);

  const commit = (next: string) => {
    if (next === iso) return;
    shown.current = next;
    const el = carrier.current;
    if (!el) return;
    // Setting the value through the element updates React's own record of it, so React does not report the
    // "input" event below a second time; the change is passed on here, once, with the real element as target.
    el.value = next;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    onCarrier({ target: el, currentTarget: el, type: "change" } as unknown as ChangeEvent<HTMLInputElement>);
  };
  const onCarrier = (event: ChangeEvent<HTMLInputElement>) => {
    setHeld(event.target.value);
    onChange?.(event);
  };
  const onText = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    setText(raw);
    const parsed = parseHrValue(type, raw);
    if (parsed !== null) { setBad(false); commit(parsed); }
  };
  const leave = (event: FocusEvent<HTMLInputElement>) => {
    const parsed = parseHrValue(type, text);
    if (parsed === null) { setBad(true); commit(""); }
    else { setBad(false); setText(formatHrValue(type, parsed)); }
    onBlur?.(event);
  };

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!wrap.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const toggleCalendar = () => {
    if (open) { setOpen(false); return; }
    const today = zagrebToday();
    const start = typedDay(text) ?? today;
    setFocusDay(inRange(start, dayMin, dayMax) ? start : dayMin !== undefined && start < dayMin ? dayMin : dayMax ?? start);
    setOpen(true);
  };
  const chooseDay = (day: string) => {
    if (!inRange(day, dayMin, dayMax)) return;
    setOpen(false);
    setBad(false);
    if (type === "date") {
      setText(formatHrValue(type, day));
      commit(day);
      opener.current?.focus();
      return;
    }
    // Date and time: the typed time stays. Without one only the date is filled in and the cursor goes to the field
    // so that the time is typed (no invented 00:00); the form value stays empty until then.
    const typedTime = parseTime(text.replace(/^\s*\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?/, "").replace(/^[\s,]+/, ""));
    const time = iso.includes("T") && /^\d{2}:\d{2}/.test(iso.split("T")[1]!) ? iso.split("T")[1]!.slice(0, 5) : typedTime;
    if (time !== null) {
      const next = `${day}T${time}`;
      setText(formatHrValue(type, next));
      commit(next);
      opener.current?.focus();
    } else {
      setText(`${formatHrDate(day)} `);
      commit("");
      visible.current?.focus();
    }
  };

  const formatId = `${fieldId}-format`;
  const errorId = `${fieldId}-invalid`;
  const calendarId = `${fieldId}-calendar`;
  const setRefs = (node: HTMLInputElement | null) => {
    visible.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) (ref as { current: HTMLInputElement | null }).current = node;
  };
  const calendar = labels.calendar ?? HR_CALENDAR;
  const genitive = labels.monthsGenitive ?? HR_MONTHS_GENITIVE;
  const dayLabel = (day: string) => `${Number(day.slice(8))}. ${genitive[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}.`;
  const field = (
    <input
      {...rest}
      ref={setRefs}
      id={fieldId}
      type="text"
      autoComplete="off"
      className={className}
      value={text}
      placeholder={labels.placeholder}
      disabled={disabled}
      aria-invalid={bad ? true : rest["aria-invalid"]}
      aria-describedby={[describedBy, formatId, bad ? errorId : undefined].filter(Boolean).join(" ")}
      onChange={onText}
      onBlur={leave}
    />
  );
  return (
    <>
      {hasCalendar ? (
        <div ref={wrap} className={styles.dateWrap}>
          <div className={styles.dateRow}>
            {field}
            <button ref={opener} type="button" className={styles.calendarButton} disabled={disabled || rest.readOnly}
              aria-label={calendar.choose} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? calendarId : undefined}
              onClick={toggleCalendar}>▾</button>
          </div>
          {open && (
            <CalendarPopup id={calendarId} className={styles.popover} focus={focusDay} onFocusChange={setFocusDay}
              value={typedDay(text) ?? ""} min={dayMin} max={dayMax} labels={calendar} dayLabel={dayLabel}
              onChoose={chooseDay} onClose={() => { setOpen(false); opener.current?.focus(); }} />
          )}
        </div>
      ) : field}
      <input
        ref={carrier}
        type={type}
        name={name}
        value={iso}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className={styles.carrier}
        onChange={onCarrier}
      />
      <span id={formatId} className={styles.sr}>{labels.format}</span>
      {bad && <p id={errorId} className={styles.dateError} role="alert">{labels.invalid}</p>}
    </>
  );
}

