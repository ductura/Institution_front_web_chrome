import { useState, type ReactNode } from "react";
import { DateTimeInput, DeskChoices, DeskToolbar } from "@ductura/ui";
import { ViewScope, type LastView } from "./ViewScope";
import { ListPanel } from "./ListPanel";
import { SavedFilters } from "./SavedFilters";
import { matches, modes, orders, type Options } from "./task-options";
import type { TaskRow } from "./model";
import s from "./TaskViews.module.css";
import css from "./ListPanel.module.css";

function Miniature({ mode }: { mode: Options["mode"] }) {
  const count = mode === "Kalendar" ? 21 : mode === "Mreža" ? 6 : mode === "Kompaktno" ? 5 : 3;
  const columns = mode === "Kalendar" ? 7 : mode === "Mreža" ? 3 : 1;
  const width = mode === "Podijeljeno" ? 28 : 60 / columns;
  const height = 33 / (count / columns);
  return <svg width="60" height="36" viewBox="0 0 60 36" aria-hidden="true" fill="currentColor">
    {Array.from({ length: count }, (_, i) =>
      <g key={i} transform={"translate(" + (i % columns * width) + " " + Math.floor(i / columns) * height + ")"}>
        <rect x="1" y="2" width={width - 2} height={height - 2} rx="1.5" opacity={columns === 7 && [3, 10, 12, 16].includes(i) ? 1 : .15} />
        {columns !== 7 && <rect x="4" y={height / 2} width={width * (i % 2 ? .4 : .58)} height="2" rx="1" />}
      </g>)}
    {mode === "Podijeljeno" && <rect x="30" y="2" width="29" height="31" rx="2" opacity=".3" />}
    {mode === "Tablica" && <path d="M22 2v31M42 2v31" stroke="currentColor" strokeWidth="2" />}
  </svg>;
}

type Props = {
  own: boolean;
  week: ((on: boolean) => void) | null;
  pinned: (row: TaskRow) => boolean;
  restore: ReactNode;
  rows: readonly TaskRow[];
  value: Options;
  change: (next: Options) => void;
  preview: (next: Options | null) => void;
  manual: (() => void) | null;
  count: number;
  total: number;
  now: number;
  order: readonly string[];
  onlyWeek: boolean;
  undo: (value: Options, week: boolean, order: readonly string[]) => void;
};

const names = { range: "Rok", deadline: "Stanje", course: "Kolegij", instructor: "Nastavnik", type: "Vrsta rada" };
const keys = Object.keys(names) as (keyof typeof names)[];
const unique = (labels: string[]) => [...new Set(labels.filter(Boolean))].sort((a,b) => a.localeCompare(b, "hr"));

export function Controls({ rows, pinned, value, change, preview, manual, week, restore, own, count, total, now, order, onlyWeek, undo }: Props) {
  const [last, remember] = useState<LastView | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const active = keys.filter(key => value[key]);
  const choices = (key: Exclude<keyof Options, "reverse">, labels: readonly string[], fallback?: string) => {
    const next = (label: string) => ({
      ...value, [key]: label,
      ...(key === "sort" && value.sort !== label ? { reverse: false, tie: !label || value.tie === label ? "" : value.tie } : {}),
    });
    return <DeskChoices className={s.choices} labels={labels} fallback={fallback} selected={value[key] ?? ""}
      preview={key === "strip" ? undefined : label => preview(label === null ? null : next(label))}
      change={label => change(next(label))} />;
  };
  const filter = (key: keyof typeof names, labels: string[], fallback: string) =>
    <div className={css.filters}>{[...labels, ""].map(label => {
      if (label === "Odaberi datum") return <button key={label} type="button" aria-expanded={dateOpen}
        aria-pressed={value.range === label} onClick={() => setDateOpen(!dateOpen)}>{label}</button>;
      if (label === "Ovaj tjedan" && week) return <button key={label} type="button" aria-label="Samo ovaj tjedan"
        aria-pressed={onlyWeek} onClick={() => { change({ ...value, range: "", date: "" }); week(!onlyWeek); }}>{label}</button>;
      const current = value[key] ?? "";
      const next = { ...value, [key]: current === label ? "" : label };
      return <button type="button" key={label} aria-label={label || (key === "range" ? "Sve" : fallback)} aria-pressed={label === current && !(key === "range" && onlyWeek)}
        onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview(next); }}
        onPointerLeave={() => preview(null)} onClick={() => { if (key === "range") { week?.(false); setDateOpen(false); } change(next); }}>
        <span>{label || fallback}</span>
        <small aria-hidden="true">{rows.filter(row => matches(row, { ...value, [key]: label }, now, pinned)).length}</small>
      </button>;
    })}</div>;
  const direction = value.sort === "Dorade i prioriteti" ? ["Viši prvo", "Niži prvo"]
    : value.sort === "Broj riječi" || value.sort === "Napredak" ? ["Više prvo", "Manje prvo"]
    : value.sort === "Zadnja izmjena" ? ["Novije prvo", "Starije prvo"]
    : value.sort === "Po roku" ? ["Najraniji prvo", "Najkasniji prvo"] : ["A → Ž", "Ž → A"];
  return <DeskToolbar panel classes={{ controls:s.controls, bar:s.bar }} clear={() => preview(null)}
    active={{
      Filtri: !!active.length || onlyWeek,
      Poredaj: own || !!value.sort || !!value.reverse || !!value.group,
      Prikaz: value.mode !== "Popis" || !!value.strip || !!value.size,
    }}>
    {(menu, close, select) => <ListPanel menu={menu} close={close} select={select} count={count} total={total}
      undo={() => undo(value, onlyWeek, order)}>
      {section => <>
        {section === "Filtri" && <>
          {active.length > 0 && <>
            <h3>Aktivni filtri</h3>
            <div className={css.chips}>
              {active.map(key => <button key={key} type="button" aria-label={"Ukloni " + names[key] + ", " + value[key]}
                onClick={() => change({ ...value, [key]: "" })}>{key === "range" && value.range === "Odaberi datum" ? value.date : value[key]} ×</button>)}
              <button type="button" onClick={() => change({ ...value, range: "", date: "", course: "", instructor: "", type: "", deadline: "" })}>Ukloni filtre</button>
            </div>
          </>}
          <h3>Rok</h3>
          {filter("range", ["Danas", ...(week ? ["Ovaj tjedan"] : []), "Idućih 7 dana", "Odaberi datum", "Rok je prošao", "Bez roka", "Ovaj mjesec"], "Svi rokovi")}
          {dateOpen && <DateTimeInput type="date" aria-label="Datum roka" value={value.range === "Odaberi datum" ? value.date ?? "" : ""}
            onChange={e => change({ ...value, range: e.target.value ? "Odaberi datum" : "", date: e.target.value })} />}
          <h3>Stanje</h3>
          {filter("deadline", ["Prikvačeni", "Novi komentari", "Vraćeno na doradu", "Nije započeto", "Započeto", "Obavijest"], "Svi zadaci")}
          <h3>Kolegij</h3>
          {filter("course", unique(rows.map(r => r.course)), "Svi kolegiji")}
          {rows.some(r => r.instructors) && <>
            <h3>Nastavnik</h3>
            {filter("instructor", unique(rows.flatMap(r => r.instructors?.split(", ") ?? [])), "Svi nastavnici")}
          </>}
          <h3>Vrsta rada</h3>
          {filter("type", unique(rows.map(r => r.typeLabel)), "Sve vrste")}
          <SavedFilters value={value} apply={next => { change(next); close(); }} />
        </>}
        {section === "Poredaj" && <>
          <h3>Poredaj prema</h3>
          {choices("sort", orders, own ? "Ručni" : "Preporučeni")}
          {value.sort && <>
            <h3>Smjer</h3>
            <div className={s.choices}>{direction.map((label, index) =>
              <button type="button" key={label} aria-pressed={!!value.reverse === !!index}
                onClick={() => change({ ...value, reverse: !!index })}>{label}</button>)}</div>
            <details><summary>Kod jednakih vrijednosti, {value.tie || "Bez dodatnog poretka"}</summary>
              {choices("tie", orders.filter(order => order !== value.sort), "Bez dodatnog poretka")}
            </details>
          </>}
          <button type="button" aria-pressed={!!value.reverse} onClick={() => change({ ...value, reverse: !value.reverse })}>Obrni redoslijed</button>
          <h3>Grupiranje</h3>
          {choices("group", ["Kolegij", "Vrsta rada", "Status", "Bez grupa"], "Preporučeno")}
          {restore}
          {manual && <button type="button" onClick={() => { close(); manual(); }}>Ručno posloži zadatke</button>}
        </>}
        {section === "Prikaz" && <>
          <small>Moji zadaci, {value.mode}</small>
          <h3>Raspored</h3>
          <div className={css.tiles}>{modes.map(mode =>
            <button type="button" key={mode} aria-pressed={value.mode === mode}
              onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview({ ...value, mode }); }}
              onPointerLeave={() => preview(null)} onClick={() => change({ ...value, mode })}>
              <Miniature mode={mode} />{mode}
            </button>)}</div>
          <div className={css.localLayout}>
          {value.mode === "Mreža" && <>
            <h3>Veličina kartice</h3>
            {choices("tile", ["Mala", "Velika"], "Srednja")}
          </>}
          <h3>Rokovi iznad popisa</h3>
          {choices("strip", ["Tjedan", "Mjesec", "Vremenska crta", "Sakrij"], "Automatski")}
          <h3>Razmak redaka</h3>
          {choices("size", ["Zbijeno", "Prostrano"], "Srednje")}
          </div>
          <ViewScope value={value} change={change} close={close} last={last} remember={remember} />
        </>}
        {section !== "Prikaz" && <button type="button" onClick={() => {
          if (section === "Poredaj") change({ ...value, sort: "", reverse: false, tie: "", group: "" });
          else {
            week?.(false);
            change({ ...value, range: "", date: "", course: "", instructor: "", type: "", deadline: "" });
          }
        }}>Vrati zadano</button>}
      </>}
    </ListPanel>}
  </DeskToolbar>;
}
