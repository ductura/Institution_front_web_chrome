import { useState } from "react";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { receiptFactsFor } from "@/client/replay-record/submitted-replay";
import styles from "./ReceiptFacts.module.css";

type Player = Extract<ReplayPlayer, { ok: true }>;

/** Independent of the selected caption. Changing the view cannot change the underlying receipt. */
export function ReceiptFacts({ record, revision, current }: {
  record: Player; revision: number; current: () => boolean;
}) {
  const [opened, setOpened] = useState<Player | null>(null);
  const facts = receiptFactsFor(record, revision);
  if (!facts || !current()) return null;
  return <details className={styles.facts} data-receipt-facts="" open={opened === record}
    onToggle={event => setOpened(event.currentTarget.open && current() ? record : null)}>
    <summary>Usporedi podatke o predaji</summary>
    {opened === record && <>
      <p>U oba pogleda ove predaje prikazani su isti podaci iz učitanog zapisa.
        Usporedite oba otiska s onima koje druga osoba vidi za istu predaju.</p>
      <dl>
        <dt>Predana verzija</dt><dd>V{facts.revision}</dd>
        <dt>Broj dijelova zapisa do predaje</dt><dd>{facts.segments}</dd>
        <dt>Broj koraka prije grupiranja u promjene</dt><dd>{record.total}</dd>
        <dt>Otisak predanog rada (SHA-256)</dt><dd><code>{facts.artifact}</code></dd>
        <dt>Otisak posljednjeg dijela zapisa (SHA-256)</dt><dd><code>{facts.head}</code></dd>
      </dl>
      <p>Ovdje se ne provjerava pristup druge osobe. Usporedba ne obuhvaća komentare, privatne bilješke ni dostupne radnje.</p>
    </>}
  </details>;
}
