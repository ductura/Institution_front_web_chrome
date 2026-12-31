import { useState, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { applyFilter, filterKey, readFilters, toggleDefault, type Filter } from "./saved-filters";
import type { Options } from "./TaskViews";
import s from "./TaskViews.module.css";

type Props = { value: Options; apply: (next: Options) => void };
export function SavedFilters(props: Props) {
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  return who ? <Library key={who} who={who} {...props} /> : null;
}

function Library({ who, value, apply }: Props & { who: string }) {
  const key = filterKey(who);
  const [list, setList] = useState(() => readFilters(who));
  const [name, setName] = useState("");
  const [editing, edit] = useState("");
  const [asked, ask] = useState("");
  const [message, report] = useState("");
  const save = (next: Filter[], notice?: string) => {
    if (pagePerson() !== who) return;
    try {
      const current = readFilters(who);
      if (JSON.stringify(current) !== JSON.stringify(list)) {
        setList(current);
        edit(""); ask("");
        report("Filtri su izmijenjeni u drugoj kartici. Provjeri popis i ponovi radnju.");
        return;
      }
      localStorage.setItem(key, JSON.stringify(next));
      setList(next);
      setName(""); edit(""); ask("");
      report(notice ?? (next.length < list.length ? "Filtar je obrisan." : "Filtar je spremljen."));
    } catch { report("Spremanje na ovom uređaju nije dostupno."); }
  };
  return <div className={s.library}>
    <details>
      <summary>Spremi kombinaciju</summary>
      <p>Na ovom uređaju, bez teksta pretrage.</p>
      <form onSubmit={event => {
        event.preventDefault();
        const label = name.trim();
        if (!label) return report("Unesite naziv kombinacije.");
        if (list.some(item => item.name !== editing && item.name.toLocaleLowerCase("hr") === label.toLocaleLowerCase("hr")))
          return report("Taj naziv već postoji.");
        if (editing) return save(list.map(item => item.name === editing ? { ...item, name: label } : item));
        if (list.length >= 20) return report("Prvo obrišite jedan od 20 spremljenih filtara.");
        const { course, type, deadline, instructor, range, date } = value;
        save([{ name: label, course, type, deadline, instructor, range, date }, ...list]);
      }}>
        <input aria-label="Naziv kombinacije" maxLength={60} placeholder="Npr. Radovi za doradu" value={name}
          onChange={event => setName(event.target.value)} />
        <button type="submit">{editing ? "Spremi naziv" : "Spremi filtar"}</button>
        {editing && <button type="button" onClick={() => { edit(""); setName(""); }}>Odustani</button>}
      </form>
    </details>
    {list.length > 0 && <p>Zadana kombinacija primjenjuje se pri otvaranju ovog popisa na ovom uređaju.</p>}
    {list.map(item => <div key={item.name} className={s.saved}>
      <button type="button" onClick={() => apply(applyFilter(value, item))}>{item.name}{item.preferred === true && " (zadano)"}</button>
      <button type="button" aria-pressed={item.preferred === true} onClick={() => save(toggleDefault(list, item),
        item.preferred === true ? "Zadani filtar je uklonjen." : "Zadani filtar je " + item.name)}>
        {item.preferred === true ? "Ukloni zadano" : "Postavi kao zadano"}
      </button>
      <button type="button" aria-label={"Preimenuj " + item.name} onClick={event => {
        edit(item.name); setName(item.name); ask("");
        const box = event.currentTarget.parentElement?.parentElement?.querySelector("details");
        if (box) { box.open = true; box.querySelector("input")?.focus(); }
      }}>Preimenuj</button>
      <button type="button" onClick={() => asked === item.name ? save(list.filter(one => one !== item)) : ask(item.name)}>
        {asked === item.name ? "Potvrdi brisanje" : "Obriši"}
      </button>
    </div>)}
    {message && <p role="status">{message}</p>}
  </div>;
}
