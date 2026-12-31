import { useDevice } from "./display-preferences";
import type { Options, TableSettings } from "./task-options";
import s from "./TaskViews.module.css";
import css from "./ListPanel.module.css";

const columns = ["Zadatak", "Kolegij", "Rok", "Status", "Nastavnik", "Napredak", "Riječi", "Zadnja izmjena"];
const weight = [2, 1.35, 1, 1, 1.25, .9, .7, 1.05];
const cardLabels: Record<string, string> = {
  course: "Kolegij", status: "Status", progress: "Napredak", due: "Rok", words: "Broj riječi", edited: "Zadnja izmjena",
};
const presets = [
  { title: "Rok i status", keys: [2,3] },
  { title: "Kolegij i rok", keys: [1,2] },
  { title: "Napredak", keys: [5,6] },
];

export function useTaskLayout(value: Options, draft: boolean) {
  const device = useDevice();
  const phone = device === "mobitel";
  const scope = draft ? phone ? "draftPhone" : "draftFull" : phone ? "phone" : "full";
  const cards = draft ? "drafts" : "tasks";
  const available = draft ? [6,7] : [1,2,3,4,5,6,7];
  const defaults = draft ? available : phone ? [2,3] : device === "tablet" ? [1,2,3,5] : available;
  const settings = value.layout?.[scope];
  const limit = phone ? 2 : available.length;
  const chosen = (settings?.columns ?? defaults).filter(id => available.includes(id)).slice(0, limit);
  const fields = value.layout?.[cards] ?? (draft ? ["words","edited"] : ["course","status","progress","due"]);
  const visible = [0, ...(chosen.length ? chosen : defaults)];
  const widths = settings?.widths ?? [];
  const tracks = visible.map(id => "minmax(0," + (weight[id]! * (widths[id] ?? 1)) + "fr)").join(" ");
  return { fields, cards, columns: visible, tracks, scope, widths, phone, available, limit } as const;
}

type Props = { draft: boolean; value: Options; change: (next: Options) => void };
export function LayoutOptions({ draft, value, change }: Props) {
  const { fields, cards, columns: visible, scope, widths, phone, available, limit } = useTaskLayout(value, draft);
  const label = (id: number) => draft && !id ? "Skica" : columns[id]!;
  if (value.mode === "Mreža") return <>
    <h3>Gustoća mreže</h3>
    <div className={css.density}>{["Mala", "", "Velika"].map((size, index) =>
      <button key={size} type="button" aria-pressed={(value.tile ?? "") === size} onClick={() => change({ ...value, tile: size })}>
        <span aria-hidden="true">{Array.from({ length: [4,2,1][index]! }, (_, k) => <i key={k} />)}</span>
        {["Kompaktno", "Standardno", "Detaljno"][index]}
      </button>)}</div>
    <h3>{draft ? "Podaci na kartici skice" : "Podaci na kartici zadatka"}</h3>
    <div className={s.choices}>{(draft ? ["words","edited"] : ["course","status","progress","due","words"]).map(key =>
      <button key={key} type="button" aria-pressed={fields.includes(key)} onClick={() => {
        const next = fields.includes(key) ? fields.filter(item => item !== key) : [...fields, key];
        change({ ...value, layout: { ...value.layout, [cards]: next } });
      }}>{cardLabels[key]}</button>)}</div>
  </>;
  if (value.mode !== "Tablica") return null;
  const update = (patch: TableSettings) => change({ ...value,
    layout: { ...value.layout, [scope]: { ...value.layout?.[scope], ...patch } } });
  const selected = visible.slice(1);
  function move(index: number, step: number) {
    const next = selected.slice();
    const [item] = next.splice(index, 1);
    next.splice(index + step, 0, item!);
    update({ columns: next });
  }
  return <>
    <h3>Stupci uz naslov{phone && " · odaberi 1 ili 2"}</h3>
    {phone && !draft && <section className={css.presets}>{presets.map(({ title, keys }) =>
      <button key={title} type="button" aria-pressed={keys.join() === selected.join()}
        onClick={() => update({ columns: keys })}>{title}</button>)}</section>}
    <div className={s.choices}>{available.map(id => {
      const shown = selected.includes(id);
      return <button type="button" key={id} aria-pressed={shown} disabled={shown ? selected.length === 1 : selected.length === limit}
        onClick={() => update({ columns: shown ? selected.filter(current => current !== id) : [...selected,id] })}>
        {label(id)}
      </button>;
    })}</div>
    <h3>Redoslijed i širina</h3>
    {visible.map((id, index) => <div key={id} className={css.field}>
      <span>{label(id)}</span>
      <select aria-label={"Širina · " + label(id)} value={widths[id] ?? 1} onChange={event => {
        const width = Number(event.target.value);
        update({ widths: columns.map((_, n) => n === id ? width : widths[n] ?? 1) });
      }}>
        <option value="0.75">Uže</option><option value="1">Srednje</option><option value="1.3">Šire</option>
      </select>
      {id !== 0 && <>
        <button type="button" aria-label={"Pomakni gore · " + label(id)} disabled={index === 1} onClick={() => move(index-1,-1)}>↑</button>
        <button type="button" aria-label={"Pomakni dolje · " + label(id)} disabled={index === selected.length} onClick={() => move(index-1,1)}>↓</button>
      </>}
    </div>)}
  </>;
}
