"use client";

import { useEffect, useState } from "react";

import { useRegion } from "../../settings/region/use-region";
import { OglInfoBox, OglNote, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { onImportConfirmed } from "./import-confirmed-event";
import { loadHistory, type DocumentHistoryPort, type HistoryView } from "./model";
import { documentHistoryMessages as text } from "./messages.hr";

/**
 * Document history (WEB-1802; M8.13, D-198 t. 6): the list of imports of one work, a part of "Povijest rada". What the file
 * says about itself is marked "tvrdnja iz datoteke". A work without an import shows nothing here.
 */
export default function DocumentHistory({ workId, port }: { workId: string; port: DocumentHistoryPort }) {
  const region = useRegion("hr");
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
      <h3 className={o.group}>{text.importsTitle}</h3>
      {view.kind === "signedOut" ? <OglNote role="alert">{text.signedOut}</OglNote> : null}
      {view.kind === "unavailable" ? <>
        <OglNote role="alert">{text.unavailable}</OglNote>
        <button type="button" className={o.soft} onClick={() => setAttempt((n) => n + 1)}>{text.retry}</button>
      </> : null}
      {view.kind === "ready" ? view.rows.map((row) => (
        <div key={row.id} data-import={row.id}>
          <OglInfoBox title={row.heading}>{[row.source, ...(row.claims.length === 0 ? [text.noClaims] : row.claims.map((claim) => claim.text))].join("\n")}</OglInfoBox>
        </div>
      )) : null}
      {view.kind === "ready" ? <OglNote>{text.note}</OglNote> : null}
    </section>
  );
}
