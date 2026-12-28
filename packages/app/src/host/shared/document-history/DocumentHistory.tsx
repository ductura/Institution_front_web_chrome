"use client";

import { useEffect, useState } from "react";

import { useRegion } from "../../settings/region/use-region";
import { OglEntry, OglIcon, OglNote, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { onImportConfirmed } from "./import-confirmed-event";
import { loadHistory, type DocumentHistoryPort, type HistoryView } from "./model";
import { documentHistoryMessages as text } from "./messages.hr";
import styles from "./DocumentHistory.module.css";

/**
 * Document history (WEB-1802; M8.13, D-198 t. 6): the list of imports of one work, a part of "Povijest rada". A row whose
 * file says more about itself opens it, and one note says that nobody checked it. A work without an import shows nothing here.
 */
export default function DocumentHistory({ workId, port }: { workId: string; port: DocumentHistoryPort }) {
  const { region } = useRegion("hr");
  const [opened, setOpened] = useState<string | null>(null);
  const [view, setView] = useState<HistoryView | null>(null);
  const [attempt, setAttempt] = useState(0);

  // A confirmed import adds a row, so the list is read again on the event.
  useEffect(() => onImportConfirmed(workId, () => setAttempt((n) => n + 1)), [workId]);
  useEffect(() => {
    let active = true;
    setView(null);
    void loadHistory(port, workId, region).then((next) => { if (active) setView(next); });
    return () => { active = false; };
  }, [workId, port, attempt, region]);

  if (view === null || view.kind === "empty") return null;
  return (
    <section aria-label={text.importsTitle}>
      <h3>{text.importsTitle}</h3>
      {view.kind === "signedOut" ? <OglNote role="alert">{text.signedOut}</OglNote> : null}
      {view.kind === "unavailable" ? <>
        <OglNote role="alert">{text.unavailable}</OglNote>
        <button type="button" className={o.soft} onClick={() => setAttempt((n) => n + 1)}>{text.retry}</button>
      </> : null}
      {view.kind === "ready" ? (
        <ul className={styles.list}>
          {view.rows.map((row) => (
            <li key={row.id} data-import={row.id}>
              {row.claims.length === 0
                ? <div className={o.entry}><OglIcon name="FileText" /><span><b>{row.name}</b><small>{row.small}</small></span></div>
                : <OglEntry icon="FileText" title={row.name} small={row.small} aria-expanded={opened === row.id}
                    onClick={() => setOpened((now) => (now === row.id ? null : row.id))} />}
              {opened === row.id ? (
                <div className={styles.claims}>{row.claims.map((claim) => <p key={claim.key}>{claim.label}: {claim.value}</p>)}</div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {view.kind === "ready" ? <OglNote>{text.note}</OglNote> : null}
    </section>
  );
}
