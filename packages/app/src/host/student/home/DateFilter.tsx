import { useLayoutEffect, useRef, useState } from "react";
import { addMonths, gridKeyTarget, isValidIso, monthGrid } from "@ductura/ui";
import { zagrebDayOf } from "./week";
import css from "./ListPanel.module.css";

type Props = { now: number; value?: string; choose: (day: string) => void; close: () => void };
const monthName = new Intl.DateTimeFormat("hr-HR", { month: "long", year: "numeric", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("hr-HR", { dateStyle: "full", timeZone: "UTC" });

export function DateFilter({ now, value, choose, close }: Props) {
  const today = zagrebDayOf(now)!;
  const selected = value && isValidIso(value) ? value : today;
  const [cursor, setCursor] = useState(selected);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal?.();
    current.current?.focus();
    return () => node.close?.();
  }, []);
  const rows = monthGrid(Number(cursor.slice(0, 4)), Number(cursor.slice(5, 7)));
  const name = monthName.format(Date.parse(cursor));
  return <dialog ref={dialog} aria-label="Datum roka" className={css.date} onCancel={close}
    onKeyDown={e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
    }}>
    <h3>Datum roka</h3>
    <header>
      <button type="button" aria-label="Prethodni mjesec" onClick={() => setCursor(addMonths(cursor, -1))}>‹</button>
      <strong aria-live="polite">{name}</strong>
      <button type="button" aria-label="Sljedeći mjesec" onClick={() => setCursor(addMonths(cursor, 1))}>›</button>
    </header>
    <table role="grid" aria-label={name} onKeyDown={e => {
      const next = gridKeyTarget(cursor, e.key);
      if (next) {
        e.preventDefault();
        setCursor(next);
        requestAnimationFrame(() => current.current?.focus());
      }
    }}>
      <thead><tr>{["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"].map(d => <th key={d}>{d}</th>)}</tr></thead>
      <tbody>{rows.map((week, n) => <tr key={n}>{week.map((date, index) => <td key={index}>
        {date && <button type="button" aria-label={fullDay.format(Date.parse(date))}
          ref={cursor === date ? current : undefined} tabIndex={date === cursor ? 0 : -1}
          aria-current={date === today ? "date" : undefined} aria-pressed={date === selected}
          onClick={() => choose(date)}>{Number(date.slice(-2))}</button>}
      </td>)}</tr>)}</tbody>
    </table>
    <button type="button" onClick={close}>Odustani</button>
  </dialog>;
}
