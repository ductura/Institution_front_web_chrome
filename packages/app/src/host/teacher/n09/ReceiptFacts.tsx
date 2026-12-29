import { useLayoutEffect, useRef, useState } from "react";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { recheckReceipt } from "@/components/replay/receipt-recheck";
import { receiptFactsFor, receiptLookupFor } from "@/client/replay-record/submitted-replay";
import styles from "./ReceiptFacts.module.css";

type Player = Extract<ReplayPlayer, { ok: true }>;

/** Independent of the selected caption. Changing the view cannot change the underlying receipt. */
export function ReceiptFacts({ record, revision, role, current, onDenied }: {
  record: Player; revision: number; role: "teacher" | "student"; current: () => boolean;
  onDenied?: ((record: Player) => void) | undefined;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  const pending = useRef<symbol | null>(null);
  const [view, setView] = useState<"checking" | "unavailable" | "ready" | null>(null);
  const facts = receiptFactsFor(record, revision);
  const lookup = receiptLookupFor(record, revision, role);
  useLayoutEffect(() => {
    const close = () => {
      pending.current = null;
      if (panel.current) panel.current.open = false;
      setView(null);
    };
    close();
    window.addEventListener("pagehide", close);
    window.addEventListener("pageshow", close);
    document.addEventListener("visibilitychange", close);
    return () => {
      pending.current = null;
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pageshow", close);
      document.removeEventListener("visibilitychange", close);
    };
  }, [lookup, current]);
  if (!lookup || !facts || !current()) return null;

  function check() {
    if (!lookup) return;
    const token = Symbol();
    pending.current = token;
    const active = () => pending.current === token && panel.current?.open === true && !document.hidden && current();
    setView("checking");
    void recheckReceipt(lookup, revision, active).then(result => {
      if (!active()) return;
      if (result === "denied") onDenied?.(record);
      setView(result === "same" ? "ready" : "unavailable");
    });
  }

  return <details ref={panel} className={styles.facts} data-receipt-facts=""
    onToggle={event => {
      if (event.currentTarget.open) {
        if (!pending.current) check();
      } else {
        pending.current = null;
        setView(null);
      }
    }}>
    {/* The browser may coalesce rapid close and open toggle events. Invalidate
        immediately on the summary action, before its native default action. */}
    <summary onClick={() => { pending.current = null; setView(null); }}>Usporedi podatke o predaji</summary>
    {view === "checking" && <p role="status">Provjeravamo potvrdu predaje.</p>}
    {view === "unavailable" && <>
      <p role="status">Potvrda predaje nije dostupna.</p>
      <button type="button" onClick={check}>Pokušaj ponovno</button>
    </>}
    {view === "ready" && <>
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
