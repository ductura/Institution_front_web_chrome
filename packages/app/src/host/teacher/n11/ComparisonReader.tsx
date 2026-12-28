"use client";

import { DiffView } from "@ductura/ui";
import { useState } from "react";
import type { N11Row } from "./model";
import styles from "./ComparisonReader.module.css";

type Change = Extract<N11Row, { change: "changed" }> | { change: "removed" | "added"; text: string };

function Passage({ row, revision, side }: { row: Change; revision: number; side: "removed" | "added" }) {
  const Mark = side === "removed" ? "del" : "ins";
  return <div className={styles.passage}>
    <strong>{side === "removed" ? "Ranija predaja" : "Novija predaja"} V{revision}</strong>
    <p>{row.change === "changed" ? row.parts.map((part, i) => part.kind === "same" ? part.text
      : part.kind === side ? <Mark key={i}>{part.text}</Mark> : null)
      : row.change === side ? <Mark>{row.text}</Mark> : <em>{side === "removed" ? "Dodano u novijoj verziji" : "Uklonjeno iz novije verzije"}</em>}</p>
  </div>;
}

/** Both teacher entry points use the same submitted pair. Keep the full text as the initial view. */
export function ComparisonReader({ rows, from, to, paper }: {
  rows: readonly N11Row[]; from: number; to: number; paper: string;
}) {
  const [single, setSingle] = useState(false);
  const [index, setIndex] = useState(0);
  const changes = rows.filter((row): row is Change => row.change !== "unchanged");
  const current = changes[index];
  return <div className={styles.reader}>
    {current && <div className={styles.controls}>
      <button type="button" data-single={single} onClick={() => setSingle(!single)}>
        {single ? "Prikaži cijeli rad" : "Pregledaj izmjene"}
      </button>
      {!single && <span>V{from} → V{to}</span>}
      {single && <div className={styles.step}>
        <button type="button" aria-label="Prethodna izmjena" disabled={index === 0} onClick={() => setIndex(index - 1)}>‹</button>
        <span role="status" aria-atomic="true">Izmjena {index + 1} od {changes.length}</span>
        <button type="button" aria-label="Sljedeća izmjena" disabled={index === changes.length - 1} onClick={() => setIndex(index + 1)}>›</button>
      </div>}
    </div>}
    <article data-submitted-text="" className={paper}>
      {single && current ? <div className={styles.pair}>
        <Passage row={current} side="removed" revision={from} />
        <Passage row={current} side="added" revision={to} />
      </div> : rows.map((row, i) => row.change === "unchanged"
        ? <p key={i} className={styles.plain}>{row.text}</p>
        : <DiffView key={i} parts={row.change === "changed" ? row.parts : [{ kind: row.change, text: row.text }]} />)}
    </article>
  </div>;
}
