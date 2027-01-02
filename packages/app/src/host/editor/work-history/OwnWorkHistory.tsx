"use client";

import { useMemo, useState } from "react";

import { useDeviceCopies } from "./DeviceCopies";
import { clientRestorePort } from "../../student/document-history/restore/client-port";
import { clientVersionNotesPort } from "./VersionExtras";
import { useRestoreEditor } from "../../student/document-history/restore/restore-editor";
import { useRestore } from "../../student/document-history/restore/use-restore";
import { useParagraphRestore } from "../../student/document-history/restore/use-paragraph-restore";
import { clientDocumentHistoryPort } from "../../shared/document-history/client-port";
import DocumentHistory from "../../shared/document-history/DocumentHistory";
import { StudioReceipts } from "../left/StudioReceipts";
import { submitText } from "../../student/submission/submit/messages.hr";
import { SubmissionRule } from "../../student/submission/submit/SubmissionRule";
import type { DocumentHistoryPort } from "../../shared/document-history/model";
import { WorkHistoryDialog, type WorkHistoryDialogProps } from "./WorkHistoryDialog";

/** R-65: how long the work is kept, on the same window as its versions; asked only when opened. */
function KeptFor({ documentId }: { documentId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{submitText.retention.title}</summary>
      {open ? <SubmissionRule documentId={documentId} view="archive" /> : null}
    </details>
  );
}

/** The window over the student's own open text: restoring goes through the editor's save path, and the imports stand under the copies. */
export function OwnWorkHistory({ importsPort, ...history }: WorkHistoryDialogProps & { importsPort?: DocumentHistoryPort }) {
  const editor = useRestoreEditor();
  const restorePort = useMemo(() => clientRestorePort(editor), [editor]);
  const restore = useRestore(history.documentId, restorePort);
  const paragraphs = useParagraphRestore(history.documentId);
  const imports = useMemo(() => importsPort ?? clientDocumentHistoryPort(), [importsPort]);
  const deviceCopies = useDeviceCopies(history.open);
  return (
    <WorkHistoryDialog {...history} notes={history.notes ?? clientVersionNotesPort} deviceCopies={deviceCopies} {...(history.canSave ? { restore, ...(paragraphs === undefined ? {} : { paragraphs }) } : {})}>
      {history.children}
      <DocumentHistory workId={history.documentId} port={imports} />
      <StudioReceipts documentId={history.documentId} />
      <KeptFor key={history.documentId} documentId={history.documentId} />
    </WorkHistoryDialog>
  );
}
