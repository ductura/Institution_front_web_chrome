import { useRef, useState, type ReactNode } from "react";
import { useTaskDates } from "./task-dates";
import { SavedFilters } from "./SavedFilters";
import { Dialog } from "@ductura/ui";
import type { Paper, PaperReader } from "../read/paper";
import { weekDays, weekTitle, addDays, adjacentMonth, longDay, weekStart, zagrebDayOf } from "./week";
import { isLate } from "./desk";
import type { TaskRow } from "./model";
import s from "./TaskViews.module.css";
import reading from "./Reading.module.css";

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
  tile?: string;
  instructor?: string;
  strip?: string;
};
export const initial: Options = { mode: "Popis", course: "", type: "", deadline: "", sort: "" };

export function matches(row: TaskRow, options: Options, now: number) {
  const due = Date.parse(row.dueAt);
  return (!options.course || options.course === row.course)
    && (!options.instructor || row.instructors?.split(", ").includes(options.instructor) === true)
    && (!options.type || options.type === row.typeLabel)
    && (!options.deadline || (options.deadline === "Rok je prošao" ? isLate(row, now)
      : options.deadline === "Bez roka" ? !Number.isFinite(due)
      : options.deadline === "Novi komentari" ? row.feedback === "new"
      : options.deadline === "Vraćeno na doradu" ? Boolean(row.revision)
      : options.deadline === "Započeto" ? row.kind === "rad"
      : options.deadline === "Nije započeto" ? row.kind === "zadatak" && !row.unknown
      : row.kind === "obavijest"));
}

export function Controls({ rows, value, change, preview, manual, week, restore, own }: {
  own: boolean;
  week: ReactNode;
  restore: ReactNode;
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
        onPointerEnter={event => {
          if (event.pointerType === "mouse" && key !== "strip" && key !== "mode" && key !== "tile" && key !== "size") preview(next);
        }}
        onPointerMove={event => {
          if (event.pointerType === "mouse" && (event.movementX || event.movementY)
            && (key === "mode" || key === "tile" || key === "size")) preview(next);
        }}
        onPointerLeave={() => preview(null)}
        onClick={() => { preview(null); change(next); }}>{label || fallback}</button>;
    })}</div>;
  return <div className={s.controls}
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) { preview(null); setMenu(""); } }}
    onKeyDown={e => { if (e.key === "Escape" && menu) { e.preventDefault(); close(); } }}>
    <div className={s.bar}>
      {["Filtri", "Poredaj", "Prikaz"].map(label =>
        <button key={label} type="button" aria-label={label === "Poredaj" ? "Način poretka, Poredaj" : label}
          data-active={(label === "Poredaj" ? own || !!value.sort || value.reverse || !!value.group
            : label === "Filtri" ? !!(value.instructor || value.deadline || value.course || value.type)
            : value.mode !== "Popis") || undefined}
          aria-expanded={menu === label} onClick={e => {
            opener.current = e.currentTarget;
            setMenu(menu === label ? "" : label);
          }}><svg aria-hidden="true" viewBox="0 0 24 24">
            <path d={label === "Filtri" ? "M3 6h18M6 12h12M9 18h6" : label === "Poredaj" ? "M7 3v18m-4-4 4 4 4-4M17 21V3m-4 4 4-4 4 4" : "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"} />
          </svg>{label}</button>)}
    </div>
    {menu && <div key={menu} className={s.options}>
      {menu === "Filtri" && <>
        {week}
        <h3>Kolegij</h3>
        {choices("course", [...new Set(rows.map(r => r.course).filter(Boolean))], "Svi kolegiji")}
        {rows.some(r => r.instructors) && <>
          <h3>Nastavnik</h3>
          {choices("instructor", [...new Set(rows.flatMap(r => r.instructors?.split(", ") ?? []))], "Svi nastavnici")}
        </>}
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
        {restore}
        {manual && <button type="button" onClick={() => { close(); manual(); }}>Ručno posloži zadatke</button>}
      </>}
      {menu === "Prikaz" && <>
        <h3>Raspored</h3>
        <div className={s.modes}>{choices("mode", modes)}</div>
        {value.mode === "Mreža" && <>
          <h3>Veličina kartice</h3>
          {choices("tile", ["Mala", "Velika"], "Srednja")}
        </>}
        <h3>Razmak redaka</h3>
        {choices("size", ["Zbijeno", "Prostrano"], "Srednje")}
        <h3>Vremenska crta</h3>
        {choices("strip", ["Tjedan", "Mjesec", "Vremenska crta", "Sakrij"], "Automatski")}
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
  const [mode, setMode] = useState<"paper" | "comments" | null>(null);
  const [paper, setPaper] = useState<Paper | null>();
  const [notes, setNotes] = useState<string[] | null>();
  const request = useRef(0);
  const exit = useRef<HTMLButtonElement>(null);
  const close = () => { request.current++; setMode(null); };
  const show = async (target: "paper" | "comments") => {
    const id = ++request.current;
    setMode(target);
    setNotes(undefined);
    setPaper(undefined);
    if (target === "comments") {
      const rows = await reader.comments?.(row.id).catch(() => null) ?? null;
      if (id === request.current) setNotes(rows);
    } else {
      const work = await reader.text(row.id, "all").catch(() => null);
      if (id === request.current) setPaper(work);
    }
  };
  const documentView = mode === "paper";
  const label = documentView ? "Pregled rada" : "Komentari";
  return <>
    <button className={s.read} type="button" onClick={() => void show(comments ? "comments" : "paper")}>
      {comments ? "Novi komentari" : "Pregled rada"}
    </button>
    {mode && <Dialog open bare initialFocus={exit} title={label + ", " + row.title} onClose={close}>
      <div className={reading.reader} data-reading={mode}>
        <header>
          <strong>{label}</strong>
          {(!documentView || reader.comments || row.feedback === "new" || row.feedback === "read" || comments) &&
            <button type="button" onClick={() => void show(documentView ? "comments" : "paper")}>
              {documentView ? "Komentari" : "Pregled rada"}
            </button>}
          <button type="button" ref={exit} aria-label="Zatvori" onClick={close}>×</button>
        </header>
        <div key={mode} className={reading.scroll} role="region" aria-label={label} tabIndex={0}>
          {!documentView ? <>
            <small>{row.course}</small>
            <h3>{row.title}</h3>
            {notes === undefined ? <p role="status">Učitavanje…</p> : notes === null ? <p role="alert">Komentari nisu dostupni.</p>
              : notes.length ? notes.map((note, i) => <article key={i}><p>{note}</p></article>) : <p>Nema komentara.</p>}
          </> : paper === undefined ? <p role="status">Učitavanje…</p> : !paper?.blocks.length ? <p role="status">Tekst rada nije dostupan.</p>
            : <article className={reading.page} lang={paper.language}>
              <small className={reading.notice}>{row.practice ? "Ogledni rad, samo za čitanje" : "Samo za čitanje"}</small>
              <small>{row.course || "Rad"}</small>
              <h1>{row.title}</h1>
              {paper.blocks.map((block, i) => block.kind === "h" ? <h2 key={i}>{block.text}</h2> : <p key={i}>{block.text}</p>)}
            </article>}
        </div>
      </div>
    </Dialog>}
  </>;
}

export function Month({ rows, now, pick }: { rows: TaskRow[]; now: number; pick: (row: TaskRow) => void }) {
  const today = zagrebDayOf(now)!;
  const [day, select] = useState(today);
  const start = day.slice(0, 7) + "-01";
  const first = weekStart(start);
  const { events } = useTaskDates(rows, now);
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
          aria-label={[longDay(date), count, ...due(date).map(event => event.label)].join(", ")} onClick={() => select(date)}>
          {Number(date.slice(-2))}{count > 0 && <sup>{count}</sup>}
        </button>;
      })}
    </div>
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
            onClick={() => choose(day)}>
            {weekday && <small>{weekday} </small>}
            <b>{Number(day.slice(-2))}{count > 1 && <sup>{count > 99 ? "99+" : count}</sup>}</b>
          </button>;
        })}
      </div>
      {selected && (events.get(selected)?.map(({ row, key, label }) =>
        <button key={key} type="button" onClick={() => pick(row)}>{label}</button>) ??
        <p role="status">Nema rokova za odabrani dan.</p>)}
    </>}
    {open && <Dialog open sheet title="Rokovi" onClose={() => overview(false)}>
      <p>{title}</p>
      {nearest && <button type="button" onClick={() => { setAnchor(nearest); select(nearest); expand(true); overview(false); }}>Najbliži rok – {longDay(nearest)}</button>}
      {days.some(day => events.has(day)) ? days.filter(day => events.has(day)).map(day =>
        <button type="button" key={day} onClick={() => { expand(true); choose(day); }}>{longDay(day)} – {events.get(day)?.map(event => event.label).join(", ")}</button>
      ) : <p>U ovom razdoblju nema rokova.</p>}
    </Dialog>}
  </section>;
}
