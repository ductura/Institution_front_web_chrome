import { layers, type Layer } from "./replay-layers";
import css from "./LayerFilter.module.css";

export const layerLabel: Record<Layer, string> = {
  content: "Dodavanje, brisanje ili zamjena sadržaja",
  structure: "Struktura",
  format: "Oblikovanje",
  sources: "Dodavanje, uklanjanje ili poredak izvora",
  citations: "Promjene broja navoda",
  explanations: "Oznake povrata, prijedloga ili razrješenja sukoba",
};

export function LayerFilter({ selected, onChange }: { selected: readonly Layer[]; onChange: (selection: Layer[]) => void }) {
  return <details className={css.filters}>
    <summary>Slojevi promjena ({selected.length})</summary>
    <fieldset>
      <legend>Prikaži promjene koje uključuju sve označene slojeve</legend>
      {layers.map(layer => <label key={layer}>
        <input type="checkbox" checked={selected.includes(layer)} onChange={event => onChange(
          event.target.checked ? [...selected, layer] : selected.filter(item => item !== layer),
        )} />
        {layerLabel[layer]}
      </label>)}
    </fieldset>
    <p>Bez odabira prikazuju se svi slojevi. Broje se prikazane promjene, a jedan događaj može imati više promjena. Izjava i komentari nisu dostupni kao slojevi.</p>
  </details>;
}
