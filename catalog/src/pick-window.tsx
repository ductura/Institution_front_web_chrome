import { Button, Icon, PickWindow, type PickSection } from "@ductura/ui";
import { useState, type ReactNode } from "react";

import type { CatalogState } from "./coverage";

const SECTIONS: readonly PickSection[] = [
  { title: "Umetni", items: [
    { id: "note", label: "Fusnota", icon: <Icon name="paragraph" /> },
    { id: "table", label: "Tablica", icon: <Icon name="paragraph" />, keys: "Ctrl+T" },
    { id: "link", label: "Poveznica", icon: <Icon name="paragraph" />, disabled: true, note: "Prvo označite tekst." },
  ] },
  { title: "Oblikuj", items: [{ id: "bold", label: "Podebljano", icon: <Icon name="bold" />, keys: "Ctrl+B" }] },
];
const TABS = [{ id: "all", label: "Sve" }, { id: "Umetni", label: "Umetni" }, { id: "Oblikuj", label: "Oblikuj" }];
const LABELS = { search: "Pretraži alate", placeholder: "Što želite napraviti?", close: "Zatvori", back: "Alati", tabs: "Vrste alata", empty: "Nema takvog alata." };

function Example({ label, sections, empty }: { label: string; sections: readonly PickSection[]; empty?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [ran, setRan] = useState("");
  const [rows, setRows] = useState(3);
  const typed = query.trim().toLocaleLowerCase("hr");
  const shown = sections.filter((section) => typed !== "" || tab === "all" || section.title === tab)
    .map((section) => ({ ...section, items: section.items.filter((item) => item.label.toLocaleLowerCase("hr").includes(typed)) })).filter((section) => section.items.length > 0);
  const items = shown.flatMap((section) => section.items);
  return <>
    <Button aria-haspopup="dialog" aria-expanded={open} onClick={() => { setQuery(""); setOpen(true); }}>{label}</Button>
    <PickWindow open={open} title="Alati" labels={empty ? { ...LABELS, empty } : LABELS} query={query} onQuery={setQuery} tabs={TABS} tab={tab} onTab={setTab} sections={shown}
      first={(items.find((item) => !item.disabled) ?? items[0])?.id}
      detail={(id) => id === "note" ? { sheet: <p>Rečenica s bilješkom.<sup>1</sup></p>, about: "Broj dolazi na mjesto kursora, a objašnjenje na dno stranice.", rule: "Vaš fakultet traži bilješke u veličini 10 pt.", action: "Umetni fusnotu" }
        : id === "table" ? { aside: `${rows} retka`, form: <Button tone="quiet" onClick={() => setRows(rows === 2 ? 3 : 2)}>Promijeni broj redaka</Button>, action: "Umetni tablicu" } : { about: "Što se dogodi kad odaberete ovaj alat.", action: "Odaberi" }}
      onRun={setRan} onClose={() => setOpen(false)} />
    <p role="status">{ran === "" ? "" : `Pokrenuto: ${ran}`}</p>
  </>;
}

export const pickWindowEntries = {
  PickWindow: {
    prazno: () => <Example sections={[]} label="Otvori izbor (prazno)" />,
    učitavanje: () => <Example sections={[]} label="Otvori izbor (učitavanje)" empty="Učitavanje…" />,
    greška: () => <Example sections={[]} label="Otvori izbor (neuspjelo)" empty="Popis se nije učitao. Pokušajte ponovno." />,
    puno: () => <Example sections={SECTIONS} label="Otvori izbor" />,
    onemogućeno: () => <Example sections={SECTIONS.map((section) => ({ ...section, items: section.items.map((item) => ({ ...item, disabled: true, note: "Rad je otvoren samo za čitanje." })) }))} label="Otvori izbor (isključeno)" />,
  } satisfies Record<CatalogState, () => ReactNode>,
};
