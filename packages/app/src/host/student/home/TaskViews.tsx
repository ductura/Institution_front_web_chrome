import { useRef, useState } from "react";
import { SavedFilters } from "./SavedFilters";
import { Dialog } from "@ductura/ui";
import type { Paper, PaperReader } from "../read/paper";
import { weekDays, weekTitle, addDays, adjacentMonth, longDay, weekStart, zagrebDayOf } from "./week";
import { isLate } from "./desk";
import type { TaskRow } from "./model";
import s from "./TaskViews.module.css";

const modes = ["Podijeljeno", "Popis", "Kompaktno", "Mreža", "Tablica", "Kalendar"] as const;
type Mode = typeof modes[number];
export type Options = {
  mode: Mode;
  course: string;
  type: string;
  deadline: string;
  sort: string;
  reverse?: boolean;
  group?: string;
  size?: string;
  strip?: string;
};
export const initial: Options = { mode: "Popis", course: "", type: "", deadline: "", sort: "" };

export function matches(row: TaskRow, options: Options, now: number) {
  const due = Date.parse(row.dueAt);
  return (!options.course || options.course === row.course)
    && (!options.type || options.type === row.typeLabel)
    && (!options.deadline || (options.deadline === "Rok je prošao" ? isLate(row, now)
      : options.deadline === "Bez roka" ? !Number.isFinite(due)
      : options.deadline === "Novi komentari" ? row.feedback === "new"
      : options.deadline === "Vraćeno na doradu" ? Boolean(row.revision)
      : options.deadline === "Započeto" ? row.kind === "rad"
      : options.deadline === "Nije započeto" ? row.kind === "zadatak" && !row.unknown
      : row.kind === "obavijest"));
}

export function Controls({ rows, value, change, preview, manual }: {
  rows: readonly TaskRow[];
  value: Options;
  change: (next: Options) => void;
  preview: (next: Options | null) => void;
  manual: (() => void) | null;
}) {
  const [menu, setMenu] = useState("");
  const opener = useRef<HTMLButtonElement | null>(null);
  const close = () => { setMenu(""); preview(null); opener.current?.focus(); };
  const choices = (key: Exclude<keyof Options, "reverse">, labels: readonly string[], fallback?: string) =>
    <div className={s.choices}>{(fallback ? ["", ...labels] : labels).map(label => {
      const next = { ...value, [key]: label };
      return <button key={label} type="button" aria-pressed={(value[key] ?? "") === label}
        onPointerEnter={event => { if (event.pointerType === "mouse" && key !== "strip") preview(next); }}
        onPointerLeave={() => preview(null)}
        onClick={() => { preview(null); change(next); }}>{label || fallback}</button>;
    })}</div>;
  return <div className={s.controls}
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) { preview(null); setMenu(""); } }}
    onKeyDown={e => { if (e.key === "Escape" && menu) { e.preventDefault(); close(); } }}>
    <div className={s.bar}>
      {["Filtri", "Poredaj", "Prikaz"].map(label =>
        <button key={label} type="button" aria-label={label === "Poredaj" ? "Način poretka, Poredaj" : label}
          aria-expanded={menu === label} onClick={e => {
            opener.current = e.currentTarget;
            setMenu(menu === label ? "" : label);
          }}>{label}</button>)}
    </div>
    {menu && <div key={menu} className={s.options}>
      {menu === "Filtri" && <>
        <h3>Kolegij</h3>
        {choices("course", [...new Set(rows.map(r => r.course).filter(Boolean))], "Svi kolegiji")}
        <h3>Vrsta rada</h3>
        {choices("type", [...new Set(rows.map(r => r.typeLabel).filter(Boolean))], "Sve vrste")}
        <h3>Rok i stanje</h3>
        {choices("deadline", ["Rok je prošao", "Bez roka", "Novi komentari", "Vraćeno na doradu", "Započeto", "Nije započeto", "Obavijest"], "Svi zadaci")}
        <SavedFilters value={value} apply={next => { change(next); close(); }} />
      </>}
      {menu === "Poredaj" && <>
        <h3>Redoslijed</h3>
        {choices("sort", ["Po nazivu", "Po kolegiju", "Najkasniji rok", "Broj riječi", "Po nastavniku", "Po vrsti rada", "Zadnja izmjena"], "Po roku")}
        <button type="button" aria-pressed={!!value.reverse} onClick={() => change({ ...value, reverse: !value.reverse })}>Obrni redoslijed</button>
        <h3>Grupiranje</h3>
        {choices("group", ["Kolegij", "Vrsta rada", "Status", "Bez grupa"], "Preporučeno")}
        {manual && <button type="button" onClick={() => { close(); manual(); }}>Ručno posloži zadatke</button>}
      </>}
      {menu === "Prikaz" && <>
        <h3>Raspored</h3>
        <div className={s.modes}>{choices("mode", modes)}</div>
        <h3>Razmak redaka</h3>
        {choices("size", ["Zbijeno", "Prostrano"], "Srednje")}
        <h3>Vremenska crta</h3>
        {choices("strip", ["Tjedan", "Vremenska crta", "Sakrij"], "Automatski")}
      </>}
      <div className={s.choices}>
        <button type="button" onClick={() => { preview(null); change(initial); }}>Vrati zadano</button>
        <button type="button" onClick={close}>Gotovo</button>
      </div>
    </div>}
  </div>;
}

export function Reading({ row, reader, comments = false }: {
  row: TaskRow; reader: PaperReader; comments?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [paper, setPaper] = useState<Paper | null>();
  const [notes, setNotes] = useState<string[] | null>();
  const request = useRef(0);
  const label = comments ? "Novi komentari" : "Pregled rada";
  const show = async () => {
    const id = ++request.current;
    setOpen(true);
    setNotes(undefined);
    setPaper(undefined);
    if (comments) {
      const rows = await reader.comments?.(row.id).catch(() => null) ?? null;
      if (id === request.current) setNotes(rows);
    } else {
      const work = await reader.text(row.id, "all");
      if (id === request.current) setPaper(work);
    }
  };
  return <>
    <button className={s.read} type="button" onClick={() => void show()}>{label}</button>
    {open && <Dialog open sheet title={label + ", " + row.title} onClose={() => { request.current++; setOpen(false); }}>
      <article className={s.paper} lang={paper?.language}>
        {comments ? notes === undefined ? "Učitavanje…" : notes === null ? "Komentari nisu dostupni."
          : notes.length ? notes.map((note, i) => <p key={i}>{note}</p>) : "Nema komentara."
          : paper === undefined ? "Učitavanje…" : !paper?.blocks.length ? "Tekst rada nije dostupan."
          : paper.blocks.map((block, i) => block.kind === "h" ? <h3 key={i}>{block.text}</h3> : <p key={i}>{block.text}</p>)}
      </article>
    </Dialog>}
  </>;
}

export function Month({ rows, now, pick }: { rows: TaskRow[]; now: number; pick: (row: TaskRow) => void }) {
  const today = zagrebDayOf(now)!;
  const [day, select] = useState(today);
  const start = day.slice(0, 7) + "-01";
  const first = weekStart(start);
  const due = (date: string) => rows.filter(row => zagrebDayOf(row.dueAt) === date);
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
          aria-label={longDay(date) + ", " + count} onClick={() => select(date)}>
          {Number(date.slice(-2))}{count > 0 && <sup>{count}</sup>}
        </button>;
      })}
    </div>
    <button type="button" onClick={() => select(today)}>Danas</button>
    {due(day).length ? due(day).map(row => <button key={row.id} type="button" onClick={() => pick(row)}>{row.title}</button>)
      : <span> Nema rokova za odabrani dan.</span>}
  </section>;
}

export function WeekStrip({ rows, now, pick }: { rows: readonly TaskRow[]; now: number; pick: (row: TaskRow) => void }) {
  const today = zagrebDayOf(now)!;
  const [offset, setOffset] = useState(0);
  const [expanded, expand] = useState(true);
  const [month, showMonth] = useState(false);
  const [selected, select] = useState("");
  const first = addDays(weekStart(today), offset * 7);
  const due = (day: string) => rows.filter(row => zagrebDayOf(row.dueAt) === day);
  const move = (n: number) => { setOffset(n); select(""); };
  return <section className={s.week} aria-label="Tjedni pregled rokova">
    <div className={s.weekBar}>
      {!month && <>
        <button type="button" aria-label="Prethodni tjedan" onClick={() => move(offset - 1)}>‹</button>
        <span aria-live="polite">{weekTitle(first)}</span>
        <button type="button" aria-label="Sljedeći tjedan" onClick={() => move(offset + 1)}>›</button>
        <button type="button" onClick={() => { move(0); expand(true); }}>Danas</button>
      </>}
      <button type="button" onClick={() => { showMonth(!month); expand(true); }}>{month ? "Tjedan" : "Mjesec"}</button>
      <button type="button" aria-label={expanded ? "Sažmi rokove" : "Proširi rokove"} aria-expanded={expanded}
        onClick={() => expand(!expanded)}>{expanded ? "⌃" : "⌄"}</button>
    </div>
    {expanded && (month ? <Month rows={[...rows]} now={now} pick={pick} /> : <>
      <div className={s.weekDays}>
        {weekDays(first).map((day, i) => {
          const tasks = due(day);
          return <button key={day} type="button"
            aria-pressed={day === selected} aria-current={day === today ? "date" : undefined}
            onClick={() => { select(selected === day ? "" : day); if (tasks.length === 1 && tasks[0]) pick(tasks[0]); }}>
            <small>{["Po", "Ut", "Sr", "Če", "Pe", "Su", "Ne"][i]}</small>
            <b>{Number(day.slice(-2))}</b>{tasks.length > 0 && <sup>{tasks.length}</sup>}
            <span className={s.spoken}>{", " + longDay(day) + ", rokova " + tasks.length}</span>
          </button>;
        })}
      </div>
      {selected && (due(selected).length ? due(selected).map(row =>
        <button key={row.id} type="button" onClick={() => pick(row)}>{row.title}</button>) :
        <p role="status">Nema rokova za odabrani dan.</p>)}
    </>)}
  </section>;
}
