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
        <div><dt>Dodavanje, brisanje ili zamjena sadržaja</dt><dd>{checked.counts.content}</dd></div>
        <div><dt>Struktura</dt><dd>{checked.counts.structure}</dd></div>
        <div><dt>Oblikovanje</dt><dd>{checked.counts.format}</dd></div>
        <div><dt>Dodavanje, uklanjanje ili poredak izvora</dt><dd>{checked.counts.sources}</dd></div>
        <div><dt>Promjene broja navoda</dt><dd>{checked.counts.citations}</dd></div>
        <div><dt>Oznake povrata, prijedloga ili razrješenja sukoba</dt><dd>{checked.counts.explanations}</dd></div>
      </dl>
    </> : <p>Brojevi događaja po sloju nisu poznati.</p>}
    <p>Brojevi događaja za izjavu i komentare nisu dostupni u ovom zapisu.</p>
  </details>;
}
