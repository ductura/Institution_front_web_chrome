import { useState, type ReactNode } from "react";
import { formatHrDate, DeskToolbar } from "@ductura/ui";
import { ViewScope, type LastView } from "./ViewScope";
import { DateFilter } from "./DateFilter";
import { LayoutOptions } from "./TaskLayout";
import type { Tab } from "./groups";
import { useDevice } from "./display-preferences";
import { ListPanel } from "./ListPanel";
import { SavedFilters } from "./SavedFilters";
import { matches, modes, orders, type Options } from "./task-options";
import type { TaskRow } from "./model";
import s from "./TaskViews.module.css";
import css from "./ListPanel.module.css";

function Miniature({ mode }: { mode: Options["mode"] }) {
  const split = mode === "Podijeljeno";
  const compact = mode === "Kompaktno";
  const listWidth = split ? 27 : 57;
  const lines = compact ? 5 : 3;
  return <svg width="60" height="36" viewBox="0 0 60 36" aria-hidden="true" fill="currentColor">
    {mode === "Kalendar" ? <>
      <rect x="3" y="4" width="54" height="6" rx="1" opacity=".6" />
      <path d="M12 1h3v6h-3zM45 1h3v6h-3z" />
      {Array.from({ length: 21 }, (_, i) => <rect key={i} x={3 + i % 7 * 8} y={12 + Math.floor(i / 7) * 8}
        width="6" height="6" rx="1" opacity={[3, 10, 12, 16].includes(i) ? 1 : .18} />)}
    </> : mode === "Tablica" ? <>
      <rect x="2" y="3" width="56" height="30" rx="2" opacity=".14" />
      <path d="M2 3h56v7H2zM25 10v23M42 10v23M2 18h56M2 26h56" stroke="currentColor" opacity=".55" />
      {[14,22,30].map(y => <path key={y} d={"M5 " + y + "h15m9 0h8m9 0h8"} stroke="currentColor" strokeWidth="2" opacity=".7" />)}
    </> : mode === "Mreža" ? Array.from({ length: 6 }, (_, i) =>
      <g key={i} transform={"translate(" + (2 + i % 3 * 19) + " " + (2 + Math.floor(i / 3) * 17) + ")"}>
        <rect width="17" height="15" opacity=".15" rx="2" />
        <rect x="2" y="2" width="13" height="6" opacity={i === 1 ? .8 : .3} />
        <rect x="2" y="10" width="10" height="2" />
      </g>) : Array.from({ length: lines }, (_, i) =>
      <g key={i} transform={"translate(2 " + (2 + i * 33 / lines) + ")"}>
        {!compact && <rect width={listWidth} height="9" rx="2" opacity=".11" />}
        <circle cx="4" cy={compact ? 2 : 4} r="1.5" />
        <rect x="8" y={compact ? 1 : 2} width={listWidth * (i % 2 ? .4 : .54)} height="2" rx="1" />
        {compact ? <rect x="45" y="1" width="10" height="2" opacity=".45" />
          : <rect x="8" y="6" width={listWidth * .32} height="1" opacity=".45" />}
      </g>)}
    {split && <><rect x="31" y="2" width="27" height="31" rx="2" opacity=".14" />
      <path d="M35 7h19v10H35zM35 22h16v1H35zM35 26h19v1H35z" opacity=".5" /></>}
  </svg>;
}

type Props = {
  tab?: Tab;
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

export function Controls({ tab = "open", rows, pinned, value, change, preview, manual, week, restore, own, count, total, now, order, onlyWeek, undo }: Props) {
  const [last, remember] = useState<LastView | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const device = useDevice();
  const draft = tab === "draft";
  const allowedOrders = draft ? ["Zadnja izmjena", "Po nazivu", "Broj riječi"]
    : tab === "sent" ? orders.filter(item => item !== "Napredak" && item !== "Dorade i prioriteti") : orders;
  const effective = week && onlyWeek ? { ...value, range: "Ovaj tjedan", date: "" } : value;
  const active = keys.filter(key => effective[key]);
  const clear = { ...value, range: "", date: "", course: "", instructor: "", type: "", deadline: "" };
  const apply = (next: Options) => {
    change(next);
    week?.(false);
    setDateOpen(false);
  };
  const filter = (key: keyof typeof names, labels: string[], fallback: string, anyFirst = false) => {
    const current = effective[key] ?? "";
    return <div className={css.filters}>{(anyFirst ? ["", ...labels] : [...labels, ""]).map(label => {
      const byDate = key === "range" && label === "Odaberi datum";
      const byWeek = key === "range" && label === "Ovaj tjedan";
      const next = { ...value, [key]: current === label ? "" : label, ...(key === "range" ? { date: "" } : {}) };
      const criteria = { ...effective, [key]: label };
      return <button type="button" key={label} aria-haspopup={byDate ? "dialog" : undefined}
        aria-label={byWeek ? "Samo ovaj tjedan" : label || (key === "range" ? "Sve" : fallback)}
        aria-pressed={label === current}
        onPointerMove={e => { if (!byDate && e.pointerType === "mouse" && (e.movementX || e.movementY)) preview(next); }}
        onPointerLeave={() => preview(null)} onClick={() => {
          if (byDate) { setDateOpen(true); return; }
          if (byWeek) { change({ ...next, range: "" }); week?.(current !== label); }
          else if (key === "range") apply(next);
          else change(next);
        }}>
        <span>{label || fallback}</span>
        {(!byDate || value.date) && <small aria-hidden="true">{rows.filter(row => matches(row, criteria, now, pinned)).length}</small>}
      </button>;
    })}</div>;
  };
  const descending = ["Dorade i prioriteti", "Broj riječi", "Napredak", "Zadnja izmjena"];
  const direction = value.sort === "Dorade i prioriteti" ? ["Niži prvo", "Viši prvo"]
    : value.sort === "Broj riječi" || value.sort === "Napredak" ? ["Manje prvo", "Više prvo"]
    : value.sort === "Zadnja izmjena" ? ["Starije prvo", "Novije prvo"]
    : value.sort === "Po roku" ? ["Najraniji prvo", "Najkasniji prvo"] : ["A → Ž", "Ž → A"];
  const sortName = (order: string) => order === "Zadnja izmjena" ? "Zadnje pisanje" : order;
  const short: Record<string,string> = { "Po roku":"Rok", "Po nazivu":"Naziv", "Po kolegiju":"Kolegij",
    "Po nastavniku":"Nastavnik", "Po stanju":"Stanje", "Po vrsti rada":"Vrsta rada", "Dorade i prioriteti":"Prioritet" };
  const tieLabel = (order: string) => order ? (short[order] ?? order)
    + (descending.includes(order) ? " ↓" : " ↑") : "Bez dodatnog poretka";
  const calendar = value.mode === "Kalendar";
  const strip = calendar ? value.strip === "Tjedan" ? "Tjedan" : "Mjesec"
    : value.strip || (device === "računalo" ? "Vremenska crta" : "Tjedan");
  return <DeskToolbar key={tab} omitFilters={draft} panel classes={{ controls:s.controls, bar:s.bar }} clear={() => preview(null)}
    active={{
      Filtri: !!active.length || onlyWeek,
      Poredaj: own || !!value.sort || !!value.reverse || !!value.group,
      Prikaz: value.mode !== "Popis" || !!value.strip || !!value.size,
    }}>
    {(menu, close, select) => <ListPanel omitFilters={draft} menu={menu} close={close} select={select} count={count} total={total}
      undo={() => undo(value, onlyWeek, order)}>
      {section => <>
        {section === "Filtri" && <>
          {active.length > 0 && <>
            <div className={css.active}><strong>Aktivni filtri</strong>
              <button type="button" onClick={() => apply(clear)}>Ukloni filtre</button>
            </div>
            <div className={css.chips}>
              {active.map(key => <button key={key} type="button" aria-label={"Ukloni " + names[key] + ", " + effective[key]}
                onClick={() => key === "range" ? apply({ ...value, range: "", date: "" }) : change({ ...value, [key]: "" })}>
                {key === "range" && value.range === "Odaberi datum" ? formatHrDate(value.date ?? "") : effective[key]} ×</button>)}
            </div>
          </>}
          <SavedFilters value={effective} apply={apply} preview={preview}>{saved => <>
            <h3>Rok</h3>
            {filter("range", ["Danas", ...(week ? ["Ovaj tjedan"] : []), "Idućih 7 dana", "Odaberi datum", "Rok je prošao", "Bez roka", "Ovaj mjesec"], "Svi rokovi")}
            {dateOpen && <DateFilter now={now} value={value.date} close={() => setDateOpen(false)}
              choose={date => apply({ ...value, range: "Odaberi datum", date })} />}
            <h3>Stanje</h3>
            {filter("deadline", ["Prikvačeni", "Novi komentari", "Vraćeno na doradu", "Nije započeto", "Započeto", "Obavijest"], "Sva stanja")}
            {(["course","instructor","type"] as const).map(key => {
              const fallback = { course: "Svi kolegiji", instructor: "Svi nastavnici", type: "Sve vrste" }[key];
              const labels = unique([...rows.flatMap(row => key === "instructor" ? row.instructors?.split(", ") ?? [] :
                [key === "type" ? row.typeLabel : row.course]), value[key] ?? "", ...saved.map(item => item[key] ?? "")]);
              return labels.length ? <details key={key} className={css.facet}>
                <summary>{names[key]}<span>{value[key] || fallback}</span></summary>
                {filter(key, labels, fallback, true)}
              </details> : null;
            })}
          </>}</SavedFilters>
        </>}
        {section === "Poredaj" && <>
          <h3>{draft ? "Redoslijed skica" : "Poredaj prema"}</h3>
          <div className={s.choices}>{["", ...allowedOrders].map(sort => {
            const next = sort === value.sort ? value : { ...value, sort, reverse: false, tie: !sort || value.tie === sort ? "" : value.tie };
            return <button type="button" key={sort} aria-pressed={value.sort === sort}
              onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview(next); }}
              onPointerLeave={() => preview(null)} onClick={() => change(next)}>{sortName(sort) || (draft ? "Zadani" : own ? "Ručni" : "Preporučeni")}</button>;
          })}</div>
          {value.sort && <>
            <h3>Smjer</h3>
            <div className={s.choices}>{direction.map((label, index) => {
              const reverse = !!index !== descending.includes(value.sort);
              return <button type="button" key={label} aria-pressed={!!value.reverse === reverse}
                onClick={() => change({ ...value, reverse })}>{label}</button>;
            })}</div>
            <details className={css.facet}><summary>Kod jednakih vrijednosti<span>{tieLabel(value.tie ?? "")}</span></summary>
              {["", ...allowedOrders.filter(order => order !== value.sort)].map(tie =>
                <button type="button" key={tie} aria-pressed={(value.tie ?? "") === tie}
                  onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview({ ...value, tie }); }}
                  onPointerLeave={() => preview(null)} onClick={e => {
                    const details = e.currentTarget.closest("details")!;
                    details.open = false;
                    details.querySelector("summary")?.focus();
                    change({ ...value, tie });
                  }}>{tieLabel(tie)}</button>)}
            </details>
          </>}
          {!draft && <>
            <h3>Grupiranje</h3>
            <div className={s.choices}>{["Rok", "Kolegij", "Status", "Vrsta rada", "Bez grupa"].map(group => {
              const selected = value.group || (own || value.sort || ["Tablica","Mreža"].includes(value.mode) ? "Bez grupa" : "Rok");
              return <button key={group} type="button" aria-pressed={selected === group}
                onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview({ ...value, group }); }}
                onPointerLeave={() => preview(null)} onClick={() => change({ ...value, group })}>
                {tab === "sent" && group === "Rok" ? "Semestar predaje" : group}
              </button>;
            })}</div>
          </>}
          <div className={css.actions}>
            {manual && <button type="button" onClick={() => { close(); manual(); }}>Ručno posloži zadatke →</button>}
            {restore}
            <button type="button" onClick={() => change({ ...value, sort: "", reverse: false, tie: "", group: "" })}>Vrati zadano</button>
          </div>
        </>}
        {section === "Prikaz" && <>
          <small>Moji zadaci · {value.mode}</small>
          <h3>Raspored</h3>
          <div className={css.tiles}>{modes.filter(mode => !draft || mode !== "Kalendar").map(mode =>
            <button type="button" key={mode} aria-pressed={value.mode === mode}
              onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview({ ...value, mode }); }}
              onPointerLeave={() => preview(null)} onClick={() => change({ ...value, mode })}>
              <Miniature mode={mode} />{mode}
            </button>)}</div>
          <div className={css.localLayout}>
          <LayoutOptions draft={draft} value={value} change={change} />
          {!draft && <>
          <h3>{calendar ? "Kalendar" : "Rokovi iznad popisa"}</h3>
          <div className={s.choices}>{(calendar ? ["Tjedan","Mjesec"] : ["Tjedan","Vremenska crta","Mjesec","Sakrij"]).map(option =>
            <button key={option} type="button" aria-pressed={strip === option} onClick={() => change({ ...value, strip: option })}>
              {!calendar && option === "Tjedan" ? "Sažeto" : option === "Sakrij" ? "Skriveno" : option}
            </button>)}</div>
          </>}
          </div>
          <ViewScope draft={draft} value={value} change={change} close={close} last={last} remember={remember} />
        </>}
      </>}
    </ListPanel>}
  </DeskToolbar>;
}
