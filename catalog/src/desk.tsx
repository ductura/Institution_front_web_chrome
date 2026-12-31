import { DeskCategories, DeskChoices, DeskSearch, DeskToolbar } from "@ductura/ui";
import { useState } from "react";
import type { CatalogState } from "./coverage";

type Control = "DeskCategories" | "DeskChoices" | "DeskSearch" | "DeskToolbar";

function Example({ control, state }: { control: Control; state: CatalogState }) {
  const full = state === "puno" || state === "onemogućeno";
  const [query, search] = useState(full ? "Analiza" : "");
  const [category, select] = useState("todo");
  const [choice, change] = useState(full ? "Popis" : "");
  return <fieldset disabled={state !== "puno" && state !== "prazno"}>
    <legend>{control === "DeskSearch" ? "Pretraga zadataka" : "Prikaz zadataka"}</legend>
    {state === "učitavanje" && <span role="status">Učitavanje zadataka…</span>}
    {state === "greška" && <span role="alert">Zadaci nisu dostupni.</span>}
    {control === "DeskCategories" && <DeskCategories label="Zadaci" items={[
      { id: "todo", label: "Za predaju", count: full ? 3 : 0 },
      { id: "done", label: "Predano", count: full ? 2 : 0 },
    ]} selected={category} onSelect={select} />}
    {control === "DeskSearch" && <DeskSearch label="Pretraži zadatke" clearLabel="Očisti" icon={null}
      clearIcon="×" value={query} onChange={search} />}
    {control === "DeskChoices" && <DeskChoices labels={["Popis", "Mreža"]} fallback="Zadano" selected={choice} change={change} />}
    {control === "DeskToolbar" && <DeskToolbar classes={{}} clear={() => undefined}
      active={{ Filtri: false, Poredaj: false, Prikaz: !!choice }}>
      {(menu, close) => <><span>{menu}</span><button type="button" onClick={close}>Zatvori</button></>}
    </DeskToolbar>}
  </fieldset>;
}

function entry(control: Control) {
  return {
    prazno: () => <Example control={control} state="prazno" />,
    učitavanje: () => <Example control={control} state="učitavanje" />,
    greška: () => <Example control={control} state="greška" />,
    puno: () => <Example control={control} state="puno" />,
    onemogućeno: () => <Example control={control} state="onemogućeno" />,
  };
}

export const deskEntries = {
  DeskSearch: entry("DeskSearch"),
  DeskToolbar: entry("DeskToolbar"),
  DeskChoices: entry("DeskChoices"),
  DeskCategories: entry("DeskCategories"),
};
