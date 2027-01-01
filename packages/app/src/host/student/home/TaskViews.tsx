import { useState } from "react";
import { useTaskDates } from "./task-dates";
import { Dialog } from "@ductura/ui";
import { useDeadlinePreview } from "./DeadlinePreview";
import { weekDays, weekTitle, addDays, adjacentMonth, longDay, weekStart, zagrebDayOf } from "./week";
import type { TaskRow } from "./model";
import s from "./TaskViews.module.css";


export { Controls } from "./TaskControls";
export { initial, matches, type Options } from "./task-options";

export function Month({ rows, now, pick }: { rows: TaskRow[]; now: number; pick: (row: TaskRow) => void }) {
  const today = zagrebDayOf(now)!;
  const [day, select] = useState(today);
  const start = day.slice(0, 7) + "-01";
  const first = weekStart(start);
  const { events } = useTaskDates(rows, now);
  const preview = useDeadlinePreview(events, select);
  const due = (date: string) => events.get(date) ?? [];
  const month = new Intl.DateTimeFormat("hr-HR", { month: "long", year: "numeric", timeZone: "UTC" });
  return <section className={s.calendar} aria-label="Kalendar rokova">
    <div className={s.bar}>
      <button type="button" aria-label="Prethodni mjesec" onClick={() => select(adjacentMonth(start, -1))}>‹</button>
      <b>{month.format(Date.parse(start))}</b>
      <button type="button" aria-label="Sljedeći mjesec" onClick={() => select(adjacentMonth(start, 1))}>›</button>
    </div>
    <div className={s.days}>
      {["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"].map(d => <span key={d}>{d}</span>)}
      {Array.from({ length: 42 }, (_, i) => {
        const date = addDays(first, i);
        const count = due(date).length;
        if (date.slice(0, 7) !== start.slice(0, 7)) return <span key={date} />;
        return <button type="button" key={date} aria-pressed={day === date}
          aria-label={[longDay(date), count, ...due(date).map(event => event.label)].join(", ")} {...preview.bind(date)}>
          {Number(date.slice(-2))}{count > 0 && <sup aria-hidden="true" data-count={count} />}
        </button>;
      })}
    </div>
    {preview.dialog}
    <button type="button" onClick={() => select(today)}>Danas</button>
    {due(day).length ? due(day).map(({ row, key, label }) => <button key={key} type="button" onClick={() => pick(row)}>{label}</button>)
      : <span> Nema rokova za odabrani dan.</span>}
  </section>;
}

function calendarTitle(first: string, last: string) {
  function label(day: string, month: "short" | "long", year = true) {
    const text = new Date(day).toLocaleDateString("hr-HR", { timeZone: "UTC", month, year: year ? "numeric" : undefined });
    return text.charAt(0).toLocaleUpperCase("hr") + text.slice(1);
  }
  if (first.slice(0, 7) === last.slice(0, 7)) return label(first, "long");
  return label(first, "short", first.slice(0, 4) !== last.slice(0, 4)) + " – " + label(last, "short");
}

export function WeekStrip({ rows, now, pick, monthly = false, onMonthChange }: { onMonthChange?: (monthly: boolean) => void; monthly?: boolean; rows: readonly TaskRow[]; now: number; pick: (row: TaskRow) => void }) {
  const today = zagrebDayOf(now)!;
  const [anchor, setAnchor] = useState("");
  const [expanded, expand] = useState(true);
  const [localMonth, showMonth] = useState(monthly);
  const month = onMonthChange ? monthly : localMonth;
  const [selected, select] = useState("");
  const [open, overview] = useState(false);
  const base = anchor || today;
  const start = base.slice(0, 7) + "-01";
  const first = weekStart(month ? start : base);
  const end = addDays(adjacentMonth(start, 1), -1);
  const days = month ? Array.from({ length: 6 }, (_, n) => addDays(first, n * 7)).filter(day => day <= end).flatMap(weekDays) : weekDays(first);
  const title = month ? calendarTitle(start, end) : calendarTitle(first, addDays(first, 6));
  const { events, nearest } = useTaskDates(rows, now);
  const move = (n: -1 | 1) => { setAnchor(month ? adjacentMonth(start, n) : addDays(base, n * 7)); select(""); };
  const choose = (day: string) => {
    const tasks = events.get(day);
    overview(false);
    select(selected === day ? "" : day);
    if (day !== selected && tasks?.length === 1 && tasks[0]) pick(tasks[0].row);
  };
  const preview = useDeadlinePreview(events, choose);
  return <section className={s.week} aria-label="Tjedni pregled rokova">
    <div className={s.weekBar}>
      <button type="button" className={s.weekArrow} aria-label={month ? "Prethodni mjesec" : "Prethodni tjedan"} onClick={() => move(-1)} />
      <button type="button" className={s.weekCaption} aria-haspopup="dialog" title="Pregled rokova" onClick={() => overview(true)}>{title}</button>
      <button type="button" className={s.weekArrow} aria-label={month ? "Sljedeći mjesec" : "Sljedeći tjedan"} onClick={() => move(1)} />
      <button type="button" onClick={() => { setAnchor(""); select(""); expand(true); }}>Danas</button>
      <button type="button" className={s.weekMode} onClick={() => { setAnchor(selected || base); (onMonthChange ?? showMonth)(!month); expand(true); }}>{month ? "Tjedan" : "Mjesec"}</button>
      <button type="button" className={s.weekFold} aria-label={expanded ? "Sažmi rokove" : "Proširi rokove"} aria-expanded={expanded}
        onClick={() => expand(!expanded)} />
    </div>
    <span className={s.spoken} role="status">{month ? title : weekTitle(first)}</span>
    {expanded && <>
      <div className={s.weekDays} role={month ? "region" : "group"} aria-label={month ? "Kalendar rokova" : "Dani u tjednu"}>
        {days.map((day, i) => {
          const count = events.get(day)?.length ?? 0;
          const weekday = ["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"][i];
          return <button key={day} type="button" aria-label={[(weekday ? weekday + " " : "") + longDay(day), "rokova " + count, ...(events.get(day) ?? []).map(event => event.label)].join(", ")}
            data-outside={month && (day < start || day > end) || undefined} data-due={count || undefined}
            aria-pressed={day === selected} aria-current={day === today ? "date" : undefined}
            {...preview.bind(day)}>
            {weekday && <small>{weekday} </small>}
            <b>{Number(day.slice(-2))}{count > 1 && <sup aria-hidden="true" data-count={count > 99 ? "99+" : count} />}</b>
          </button>;
        })}
      </div>
      {selected && (events.get(selected)?.map(({ row, key, label }) =>
        <button key={key} type="button" onClick={() => pick(row)}>{label}</button>) ??
        <p role="status">Nema rokova za odabrani dan.</p>)}
    </>}
    {preview.dialog}
    {open && <Dialog open sheet title="Rokovi" onClose={() => overview(false)}>
      <p>{title}</p>
      {nearest && <button type="button" onClick={() => { setAnchor(nearest); select(nearest); expand(true); overview(false); }}>Najbliži rok – {longDay(nearest)}</button>}
      {days.some(day => events.has(day)) ? days.filter(day => events.has(day)).map(day =>
        <button type="button" key={day} onClick={() => { expand(true); choose(day); }}>{longDay(day)} – {events.get(day)?.map(event => event.label).join(", ")}</button>
      ) : <p>U ovom razdoblju nema rokova.</p>}
    </Dialog>}
  </section>;
}
