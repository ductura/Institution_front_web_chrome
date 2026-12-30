"use client";

// ED-16 (NF2-P14): mounted with the work's session controls, where the document is known. It answers
// the "Povijest i usporedba" request of every entry (header, view menu, Ctrl+K, left panel) with the
// one dialog, over the real time-machine port, and the "Usporedi predaje" request (ED-OGL-26) with the comparison of two
// submissions over the shared comparison client. It also answers Ctrl+S
// ("Ručna kopija", ED-OGL-20-RUCNA-KOPIJA).
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { commentReturn } from "../../shared/replay-entry/entry";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { offerWorkHistory, WORK_COMPARE_EVENT, WORK_HISTORY_EVENT } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { useLocalEditorIfAny, useLocalSignedOutIfAny, useLocalSubmittedIfAny } from "@/components/editor/LocalDocument";
import { clientTimeMachinePort } from "../../student/time-machine/client-port";
import type { TimeMachinePort } from "../../student/time-machine/model";
import { workBlocks } from "../../shared/work-paper/saved-work";
import { useWorkPageFormat } from "../page-format/use-work-page-format";
import { readTeam } from "../../student/work-team/read";
import { SubmissionCompareDialog } from "../compare/LazySubmissionCompareDialog";
import { useDeviceCopies } from "./DeviceCopies";
import type { CopyReaders, WorkHistoryDialogProps } from "./WorkHistoryDialog";
import { postTimeMachineCheckpoint } from "../../../../../../src/client/time-machine.ts";
import { ManualCopyKey } from "./ManualCopyKey";
import { clientRestorePort } from "../../student/document-history/restore/client-port";
import { useRestoreEditor } from "../../student/document-history/restore/restore-editor";
import { useRestore } from "../../student/document-history/restore/use-restore";
import { clientDocumentHistoryPort } from "../../shared/document-history/client-port";
import DocumentHistory from "../../shared/document-history/DocumentHistory";
import type { DocumentHistoryPort } from "../../shared/document-history/model";
import { StudioReceipts } from "../left/StudioReceipts";

const WorkHistoryDialog = lazy(() => import("./WorkHistoryDialog").then((m) => ({ default: m.WorkHistoryDialog })));

export type WorkHistoryHostProps = {
  readonly documentId: string;
  /** Tells whether the last submission still waits for its receipt. */
  readonly assignmentId?: string;
  readonly replayHref: string;
  readonly draftAccess?: React.ReactNode;
  readonly port?: TimeMachinePort;
  readonly client?: ComparisonApi;
  readonly importsPort?: DocumentHistoryPort;
  /** Overrides whether "Spremi točku" is offered; by default it is, while the work in this tab is not submitted. */
  readonly canSave?: boolean;
  readonly saveCheckpoint?: WorkHistoryDialogProps["saveCheckpoint"];
};

export function WorkHistoryHost({ documentId, assignmentId, replayHref, draftAccess, port, client, importsPort, canSave, saveCheckpoint }: WorkHistoryHostProps) {
  const [view, setView] = useState<"history" | "compare" | null>(null);
  // Keep the dialog mounted after its first request: saving a named copy can outlive the window.
  const [historyRequested, setHistoryRequested] = useState(false);
  const close = () => setView(null);
  const submitted = useLocalSubmittedIfAny();
  const mayPoint = canSave ?? submitted === false;
  const realPort = useMemo(() => port ?? clientTimeMachinePort(), [port]);
  const realClient = useMemo(() => client ?? createApi(), [client]);
  // Only once the document is known: before that a request is not taken, so it is not kept for later.
  // Once the session has ended the windows go too, with every text they have read, as the sheet does.
  const signedOut = useLocalSignedOutIfAny();
  const known = documentId !== "" && !signedOut;
  useEffect(() => {
    if (!known) return undefined;
    const search = new URLSearchParams(window.location.search);
    const openHistory = () => {
      setHistoryRequested(true);
      setView("history");
    };
    if (search.get("povijest") === "1") openHistory();
    // The Mentor card may not be mounted until its drawer opens on phones.
    const group = commentReturn(window.location.search) ? "comments"
      : search.get("usporedi") === "1" && !search.has("povijest") ? "work" : null;
    const frame = group ? window.requestAnimationFrame(() => requestPanel(group)) : null;
    const asked = (event: Event) => {
      event.preventDefault();
      if (event.type === WORK_COMPARE_EVENT) setView("compare");
      else openHistory();
    };
    document.addEventListener(WORK_HISTORY_EVENT, asked);
    document.addEventListener(WORK_COMPARE_EVENT, asked);
    const withdraw = offerWorkHistory();
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      withdraw();
      document.removeEventListener(WORK_HISTORY_EVENT, asked);
      document.removeEventListener(WORK_COMPARE_EVENT, asked);
    };
  }, [known]);
  const [readers, setReaders] = useState<CopyReaders>("unknown");
  const reading = view === "history";
  useEffect(() => {
    if (!reading || assignmentId === undefined) return undefined;
    let live = true;
    void readTeam(createApi(), assignmentId).then((team) => {
      if (live) setReaders(team.kind !== "ok" ? "unknown" : team.view.state !== "disabled" && team.view.documentMode === "shared_document" ? "team" : "own");
    });
    return () => { live = false; };
  }, [reading, assignmentId]);
  const editor = useLocalEditorIfAny();
  // The text now in the editor, as the blocks of its sheet, read when a comparison is asked for.
  const readCurrent = useCallback(() => (editor === null || editor.isDestroyed ? null : workBlocks(editor.getJSON())), [editor]);
  // The same page rules as the editor's sheet, read only once the history is open.
  const { format } = useWorkPageFormat(reading ? assignmentId : undefined, null);
  if (!known) return null;
  const history: WorkHistoryDialogProps = {
    open: view === "history", onClose: close, onCompare: () => setView("compare"), documentId, port: realPort, replayHref, canSave: mayPoint, readers, format,
    ...(editor === null ? {} : { readCurrent }), ...(saveCheckpoint === undefined ? {} : { saveCheckpoint }),
  };
  // ED-OGL-20-RUCNA-KOPIJA: Ctrl+S keeps "Ručna kopija" only inside the editor's document (where the tab's unconfirmed
  // changes are known); the teacher's editor does not mount this host, as the sample's mentor makes no copy.
  return <>
    {editor !== null ? <ManualCopyKey documentId={documentId} may={mayPoint} save={saveCheckpoint ?? postTimeMachineCheckpoint} /> : null}
    {/* Outside the editor's document (the teacher's page) there is no text to restore into and no import to show. */}
    {historyRequested && <Suspense fallback={null}>
      {submitted === null ? <WorkHistoryDialog {...history} /> : <OwnWorkHistory key={documentId} {...history} importsPort={importsPort}>{reading && !submitted ? draftAccess : null}</OwnWorkHistory>}
    </Suspense>}
    {view === "compare" ? <SubmissionCompareDialog client={realClient} documentId={documentId} assignmentId={assignmentId} replayHref={replayHref} onClose={close} /> : null}
  </>;
}

/** The window over the student's own open text: restoring goes through the editor's save path, and the imports stand under the copies. */
function OwnWorkHistory({ importsPort, ...history }: WorkHistoryDialogProps & { importsPort?: DocumentHistoryPort }) {
  const editor = useRestoreEditor();
  const restorePort = useMemo(() => clientRestorePort(editor), [editor]);
  const restore = useRestore(history.documentId, restorePort);
  const imports = useMemo(() => importsPort ?? clientDocumentHistoryPort(), [importsPort]);
  const deviceCopies = useDeviceCopies(history.open);
  return (
    <WorkHistoryDialog {...history} deviceCopies={deviceCopies} {...(history.canSave ? { restore } : {})}>
      {history.children}
      <DocumentHistory workId={history.documentId} port={imports} />
      <StudioReceipts documentId={history.documentId} />
    </WorkHistoryDialog>
  );
}
