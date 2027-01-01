import { layers, type Layer } from "./replay-layers";
import { panelMessages as pm } from "./panel.messages.hr";
import css from "./LayerFilter.module.css";

export type FilterLayer = Layer | "note";
export const layerLabel: Record<FilterLayer, string> = {
  note: "Spremljeno objašnjenje na prvom koraku",
  content: "Dodavanje, brisanje ili zamjena sadržaja",
  structure: "Struktura",
  format: "Oblikovanje",
  sources: "Dodavanje, uklanjanje ili poredak izvora",
  citations: "Promjene broja navoda",
  explanations: "Oznake povrata, prijedloga ili razrješenja sukoba",
};

export function LayerFilter({ selected, onChange, notes, counts }: {
  selected: readonly FilterLayer[]; onChange: (selection: FilterLayer[]) => void; notes: boolean;
  counts: ReadonlyMap<FilterLayer, number>;
}) {
  const available: readonly FilterLayer[] = notes ? [...layers, "note"] : layers;
  return <details className={css.filters}>
    <summary>Slojevi promjena ({selected.length})</summary>
    <fieldset>
      <legend>Prikaži promjene koje uključuju sve označene slojeve</legend>
      {available.map(layer => <label key={layer}>
        <input type="checkbox" checked={selected.includes(layer)} onChange={event => onChange(
          event.target.checked ? [...selected, layer] : selected.filter(item => item !== layer),
        )} />
        {pm.counted(layerLabel[layer], counts.get(layer)!)}
      </label>)}
    </fieldset>
    {!notes && <p>Podaci za sloj spremljenih objašnjenja nisu dostupni.</p>}
    <p>Bez odabira prikazuju se svi slojevi. Broje se prikazane promjene, a jedan događaj može imati više promjena. Oznake komentara pale se i gase u popisu „Pregled od predaje ili komentara”. Izjava nije dostupna kao sloj.</p>
  </details>;
}
