"use client";

// PIL-D7-POVIJEST: the "Povijest dokumenta" entry of the editor's left panel. The student's saved
// versions and the text of the chosen one (read only), then the comparison of two versions; both
// through the real port on src/client/time-machine.ts. PIL-D7-OBNOVA: "Vrati raniju verziju" below
// them saves the chosen text through the editor's own save path; the list is read again after it.
// ED-16 (NF2-P14): the comparison is no longer here; "Povijest i usporedba" opens the one dialog.
import { useEffect, useMemo, useState } from "react";
import { Button } from "@ductura/ui";

import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { clientTimeMachinePort } from "../../student/time-machine/client-port";
import RestoreHost from "../../student/document-history/restore/RestoreHost";
import DocumentHistory from "../../shared/document-history/DocumentHistory";
import type { DocumentHistoryPort } from "../../shared/document-history/model";
import { clientDocumentHistoryPort } from "../../shared/document-history/client-port";
import { onImportConfirmed } from "../../shared/document-history/import-confirmed-event";
import { StudioReceipts } from "./StudioReceipts";
import VersionHistory from "../../student/time-machine/VersionHistory";
import type { TimeMachinePort } from "../../student/time-machine/model";
import { workHistoryHr } from "../work-history/messages.hr";
import styles from "./Left.module.css";

export function HistorySection({ documentId, port, importsPort: given }: { documentId: string; port?: TimeMachinePort; importsPort?: DocumentHistoryPort }) {
  const real = useMemo(() => port ?? clientTimeMachinePort(), [port]);
  const importsPort = useMemo(() => given ?? clientDocumentHistoryPort(), [given]);
  const [round, setRound] = useState(0);
  const [importRound, setImportRound] = useState(0);
  // A confirmed import adds a row; the panel stays mounted, so the list is read again on the event.
  useEffect(() => onImportConfirmed(documentId, () => setImportRound((n) => n + 1)), [documentId]);
  return (
    <div className={`${styles.stack} ${styles.history}`}>
      <VersionHistory key={`versions-${documentId}-${round}`} documentId={documentId} port={real} />
      <RestoreHost key={`restore-${documentId}`} documentId={documentId} history={real} onRestored={() => setRound((n) => n + 1)} />
      <DocumentHistory key={`imports-${documentId}-${importRound}`} workId={documentId} port={importsPort} />
      <StudioReceipts key={`studio-${documentId}`} documentId={documentId} />
      <div><Button tone="secondary" aria-haspopup="dialog" onClick={() => requestWorkHistory()}>{workHistoryHr.title}</Button></div>
    </div>
  );
}
