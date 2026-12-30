import { layerLabel } from "./LayerFilter";
import { layers } from "./replay-layers";
import { useMemo } from "react";
import { replayContents, type RecordPlayer } from "./replay-contents";
import css from "./ReplayContents.module.css";

export function ReplayContents({ record }: { record: RecordPlayer }) {
  const { checked, gaps, reported } = useMemo(() => replayContents(record), [record]);
  return <details className={css.card} data-replay-contents="">
    <summary>Sadržaj zapisa. Događaji s koracima: {checked?.events ?? "nepoznato"}. Praznine: {gaps}</summary>
    <p>Format koraka: {record.transactionFormat ?? "nepoznat"}. Trajanje rada nije poznato.</p>
    {gaps > 0 && <p>Prikazani su samo dostupni dijelovi zapisa. Uzrok prekida nije poznat.</p>}
    {record.end === "stopped" && <p>Reprodukcija staje na prekidu.</p>}
    {reported && <p>Uređaj je prijavio da neki raniji koraci nisu primljeni.</p>}
    {checked ? <>
      <p>Broj događaja po sloju. Isti se događaj u svakom sloju broji jednom, a može pripadati više slojeva.</p>
      <dl>
        {layers.map(layer => <div key={layer}><dt>{layerLabel[layer]}</dt><dd>{checked.counts[layer]}</dd></div>)}
      </dl>
    </> : <p>Brojevi događaja po sloju nisu poznati.</p>}
    <p>Brojevi događaja za izjavu i komentare nisu dostupni u ovom zapisu.</p>
  </details>;
}
