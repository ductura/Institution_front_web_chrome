import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTaskDates } from "./task-dates";
import { Dialog } from "@ductura/ui";
import { useDeadlinePreview } from "./DeadlinePreview";
import { weekDays, weekTitle, addDays, adjacentMonth, longDay, weekStart, zagrebDayOf } from "./week";
import type { TaskRow } from "./model";
import s from "./TaskViews.module.css";


export { Controls } from "./TaskControls";
export { initial, matches, type Options } from "./task-options";

type CalendarProps = {
  now: number;
  monthly?: boolean;
  onMonthChange?: (monthly: boolean) => void;
  full?: boolean;
};
type Standalone = CalendarProps & { rows: readonly TaskRow[]; pick: (row: TaskRow) => void };

export function Month(props: Standalone) {
  return <WeekStrip {...props} full monthly />;
}

export function WeekStrip({ rows, pick, ...props }: Standalone) {
  const dates = useTaskDates(rows, props.now);
  const [selected, select] = useState("");
  return <TaskCalendar {...props} dates={dates} selected={selected} select={day => {
    select(day);
    const matches = dates.events.get(day);
    if (matches?.length === 1 && matches[0]) pick(matches[0].row);
  }} />;
}

function calendarTitle(first: string, last: string) {
  function label(day: string, month: "short" | "long", year = true) {
    const text = new Date(day).toLocaleDateString("hr-HR", { timeZone: "UTC", month, year: year ? "numeric" : undefined });
    return text.charAt(0).toLocaleUpperCase("hr") + text.slice(1);
  }
  if (first.slice(0, 7) === last.slice(0, 7)) return label(first, "long");
  return label(first, "short", first.slice(0, 4) !== last.slice(0, 4)) + " – " + label(last, "short");
}

export function TaskCalendar({ dates, now, monthly = false, onMonthChange, selected, select, full }: CalendarProps & {
  dates: ReturnType<typeof useTaskDates>;
  selected: string;
  select: (day: string) => void;
}) {
  const today = zagrebDayOf(now)!;
  const [anchor, setAnchor] = useState(selected);
  const [expanded, expand] = useState(true);
  const [localMonth, showMonth] = useState(monthly);
  const month = onMonthChange ? monthly : localMonth;
  const [open, overview] = useState(false);
  const [cursor, setCursor] = useState("");
  const focusDay = useRef("");
  const strip = useRef<HTMLDivElement>(null);
  const touch = useRef<{x: number; y: number} | null>(null);
  const base = anchor || today;
  const start = base.slice(0, 7) + "-01";
  const first = weekStart(month ? start : base);
  const end = addDays(adjacentMonth(start, 1), -1);
  const days = month ? Array.from({ length: 6 }, (_, n) => addDays(first, n * 7)).filter(day => day <= end).flatMap(weekDays) : weekDays(first);
  const title = month ? calendarTitle(start, end) : calendarTitle(first, addDays(first, 6));
  const { events, nearest } = dates;
  const current = [cursor, selected, today, base].find(date => days.includes(date)) ?? first;
  useEffect(() => {
    if (selected) setAnchor(selected);
  }, [selected]);
  useEffect(() => {
    if (!focusDay.current) return;
    strip.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay.current}"]`)?.focus({ preventScroll: true });
    focusDay.current = "";
  });
  const move = (n: -1 | 1) => {
    setAnchor(month ? adjacentMonth(start, n) : addDays(base, n * 7));
    setCursor("");
  };
  const reveal = (date: string) => {
    expand(true);
    setCursor(date);
    setAnchor(date);
    focusDay.current = date;
  };
  const navigate = (event: KeyboardEvent, day: string, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const offsets: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -(index % 7), End: 6 - index % 7,
    };
    const delta = offsets[event.key];
    if (event.key === "PageUp" || event.key === "PageDown") {
      const by = event.key === "PageUp" ? -1 : 1;
      reveal(month ? adjacentMonth(day, by) : addDays(day, by * 7));
    } else if (typeof delta === "number") {
      const next = addDays(day, delta);
      if (days.includes(next) && (!month || (next >= start && next <= end))) {
        strip.current?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
      } else reveal(next);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const choose = (day: string) => {
    overview(false);
    expand(true);
    setAnchor(day);
    select(selected === day ? "" : day);
  };
  const preview = useDeadlinePreview(events, choose);
  return <section className={s.week} aria-label={full ? "Kalendar rokova" : "Tjedni pregled rokova"}
    onTouchStart={e => {
      const point = e.touches[0];
      touch.current = e.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : null;
    }}
    onTouchCancel={() => { touch.current = null; }}
    onTouchEnd={e => {
      const origin = touch.current, point = e.changedTouches[0];
      touch.current = null;
      if (!origin || !point) return;
      const distance = point.clientX - origin.x;
      if (Math.abs(distance) > Math.max(48, Math.abs(point.clientY - origin.y) * 1.6)) move(distance < 0 ? 1 : -1);
    }}>
    {!expanded && !full ? <button type="button" onClick={() => expand(true)}>Prikaži rokove</button> : <>
    <div className={s.weekBar}>
      <button type="button" className={s.weekArrow} aria-label={month ? "Prethodni mjesec" : "Prethodni tjedan"} onClick={() => move(-1)} />
      <button type="button" className={s.weekCaption} aria-haspopup="dialog" title="Pregled rokova" onClick={() => overview(true)}>{title}</button>
      <button type="button" className={s.weekArrow} aria-label={month ? "Sljedeći mjesec" : "Sljedeći tjedan"} onClick={() => move(1)} />
      <button type="button" onClick={() => { setAnchor(""); setCursor(""); select(""); }}>Danas</button>
      <button type="button" className={s.weekMode} onClick={() => (onMonthChange ?? showMonth)(!month)}>{month ? "Tjedan" : "Mjesec"}</button>
      {!full && <button type="button" className={s.weekFold} aria-label="Sažmi rokove" aria-expanded onClick={() => expand(false)} />}
    </div>
    <span className={s.spoken} role="status">{month ? title : weekTitle(first)}</span>
    <div ref={strip} className={s.weekDays} role="group" aria-label={month ? "Dani u mjesecu" : "Dani u tjednu"}>
      {days.map((day, i) => {
        const entries = events.get(day) ?? [];
        const count = entries.length;
        const weekday = ["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"][i];
        const description = [new Date(day).toLocaleDateString("hr-HR", { weekday: "long", timeZone: "UTC" }), longDay(day), "rokova " + count, ...entries.map(event => event.label)].join(", ");
        const dayNumber = Number(day.slice(-2));
        const binding = preview.bind(day);
        // The name opens with what is on screen, so speaking it finds the day.
        const name = [weekday, Number(day.slice(-2))].filter(Boolean).join(" ") + ", " + description;
        return <button key={day} type="button" aria-label={name} title={description}
          data-outside={month && (day < start || day > end) || undefined} data-due={count || undefined}
          aria-pressed={day === selected} aria-current={day === today ? "date" : undefined}
          data-day={day} tabIndex={day === current ? 0 : -1} onFocus={() => setCursor(day)}
          {...binding} onKeyDown={event => { binding.onKeyDown?.(event); navigate(event, day, i); }}>
          {weekday && <small>{weekday} </small>}
          <b>{dayNumber}{count > 1 && <sup aria-hidden="true" data-count={count > 99 ? "99+" : count} />}</b>
        </button>;
      })}
    </div>
    </>}
    {preview.dialog}
    {open && <Dialog open sheet title="Rokovi" onClose={() => overview(false)}>
      <div className={s.agenda}>
        <p>{title}</p>
        {nearest && <button type="button" onClick={() => { overview(false); reveal(nearest); }}>Najbliži rok, {longDay(nearest)}</button>}
        {days.some(day => events.has(day)) ? days.filter(day => events.has(day)).map(day =>
          <button type="button" key={day} onClick={() => choose(day)}>{longDay(day)}<small>{events.get(day)?.map(event => event.label).join(", ")}</small></button>
        ) : <p>U ovom razdoblju nema rokova.</p>}
      </div>
    </Dialog>}
  </section>;
}
