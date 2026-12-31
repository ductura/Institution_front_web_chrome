import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { applyFilter, filterKey, readFilters, toggleDefault, type Filter } from "./saved-filters";
import type { Options } from "./task-options";
import s from "./TaskViews.module.css";
import css from "./ListPanel.module.css";

type Props = {
  value: Options;
  apply: (next: Options) => void;
  preview: (next: Options | null) => void;
  children: (list: Filter[]) => ReactNode;
};
export function SavedFilters(props: Props) {
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  return who ? <Library key={who} who={who} {...props} /> : props.children([]);
}

function Library({ who, value, apply, preview, children }: Props & { who: string }) {
  const key = filterKey(who);
  const [list, setList] = useState(() => readFilters(who));
  const [asked, ask] = useState("");
  const [message, report] = useState("");
  const creation = useRef<HTMLDetailsElement>(null);
  const library = useRef<HTMLDetailsElement>(null);
  const save = (next: Filter[], notice?: string) => {
    if (pagePerson() !== who) return false;
    try {
      const current = readFilters(who);
      if (JSON.stringify(current) !== JSON.stringify(list)) {
        setList(current);
        ask("");
        report("Filtri su izmijenjeni u drugoj kartici. Provjeri popis i ponovi radnju.");
        return false;
      }
      localStorage.setItem(key, JSON.stringify(next));
      setList(next);
      ask("");
      report(notice ?? (next.length < list.length ? "Filtar je obrisan." : "Filtar je spremljen."));
      return true;
    } catch { report("Spremanje na ovom uređaju nije dostupno."); return false; }
  };
  function submit(input: HTMLInputElement, editing?: Filter) {
    const name = input.value.trim();
    if (!name) input.setCustomValidity("Unesite naziv kombinacije.");
    else if (list.some(item => item !== editing && item.name.toLocaleLowerCase("hr") === name.toLocaleLowerCase("hr")))
      input.setCustomValidity("Taj naziv već postoji.");
    else if (!editing && list.length >= 20) input.setCustomValidity("Prvo obrišite jedan od 20 spremljenih filtara.");
    if (!input.reportValidity()) return;
    if (editing) return save(list.map(item => item === editing ? { ...item, name } : item));
    const { course, type, deadline, instructor, range, date } = value;
    if (save([{ name, course, type, deadline, instructor, range, date }, ...list])) {
      input.value = "";
      creation.current!.open = false;
      requestAnimationFrame(() => {
        if (library.current) { library.current.open = true; library.current.querySelector("summary")?.focus(); }
      });
    }
  }
  return <>
    {list.length > 0 && <details ref={library} className={s.library}>
      <summary>Spremljene kombinacije ({list.length})</summary>
      <div className={css.chips}>{list.map(item =>
        <button type="button" key={item.name} aria-pressed={Object.entries(applyFilter(value, item)).every(
          ([k,v]) => (value[k as keyof Options] ?? "") === v)}
          onPointerMove={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) preview(applyFilter(value,item)); }}
          onPointerLeave={() => preview(null)}
          onClick={() => { apply(applyFilter(value, item)); report("Odabrano · " + item.name); }}>
          {item.name}{item.preferred === true && " · Zadano"}
        </button>)}</div>
      <details>
        <summary>Uredi spremljene filtre</summary>
        <p>Promjene spremljenih kombinacija ostaju i ako poništiš odabir na popisu.</p>
        <p>Zadana kombinacija primjenjuje se pri otvaranju ovog popisa na ovom uređaju.</p>
        {list.map(item => <form key={item.name} className={s.saved} onSubmit={e => {
          e.preventDefault(); submit(e.currentTarget.querySelector("input")!, item);
        }}>
          <input aria-label={"Naziv filtra " + item.name} maxLength={50} defaultValue={item.name}
            onInput={e => e.currentTarget.setCustomValidity("")} />
          <button type="submit" aria-label={"Preimenuj " + item.name}>Preimenuj</button>
          <button type="button" aria-pressed={item.preferred === true} onClick={() => save(toggleDefault(list, item),
            item.preferred === true ? "Zadani filtar je uklonjen." : "Zadani filtar je " + item.name)}>
            {item.preferred === true ? "Ukloni zadano" : "Postavi kao zadano"}
          </button>
          <button type="button" onClick={() => asked === item.name ? save(list.filter(one => one !== item)) : ask(item.name)}>
            {asked === item.name ? "Potvrdi brisanje" : "Obriši"}
          </button>
        </form>)}
      </details>
    </details>}
    {message && <p role="status">{message}</p>}
    {children(list)}
    <details ref={creation} className={s.library}>
      <summary className={css.create}>Spremi kombinaciju</summary>
      <p>Tekst pretrage neće se spremiti.</p>
      <form className={css.createForm} onSubmit={e => {
        e.preventDefault(); submit(e.currentTarget.querySelector("input")!);
      }}>
        <input aria-label="Naziv kombinacije" maxLength={50} placeholder="Npr. Radovi za doradu"
          onInput={e => e.currentTarget.setCustomValidity("")} />
        <button type="submit">Spremi filtar</button>
      </form>
    </details>
  </>;
}
