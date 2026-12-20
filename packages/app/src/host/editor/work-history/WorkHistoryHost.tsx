"use client";

// ED-16 (NF2-P14): mounted with the work's session controls, where the document is known. It answers
// the "Povijest i usporedba" request of every entry (header, view menu, Ctrl+K, left panel) with the
// one dialog, over the real time-machine port and the shared comparison client. It also answers Ctrl+S
// ("Ručna kopija", ED-OGL-20-RUCNA-KOPIJA).
import { useCallback, useEffect, useMemo, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { commentReturn } from "../../teacher/n09/entry";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { offerWorkHistory, WORK_HISTORY_EVENT } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { useLocalEditorIfAny, useLocalSubmittedIfAny } from "@/components/editor/LocalDocument";
import { clientTimeMachinePort } from "../../student/time-machine/client-port";
import { versionText, type TimeMachinePort, type VersionText } from "../../student/time-machine/model";
import { WorkHistoryDialog, type WorkHistoryDialogProps } from "./WorkHistoryDialog";
import { postTimeMachineCheckpoint } from "../../../../../../src/client/time-machine.ts";
import { ManualCopyKey } from "./ManualCopyKey";

export type WorkHistoryHostProps = {
  readonly documentId: string;
  readonly replayHref: string;
  readonly port?: TimeMachinePort;
  readonly client?: ComparisonApi;
  /** Overrides whether "Spremi točku" is offered; by default it is, while the work in this tab is not submitted. */
  readonly canSave?: boolean;
  readonly saveCheckpoint?: WorkHistoryDialogProps["saveCheckpoint"];
};

export function WorkHistoryHost({ documentId, replayHref, port, client, canSave, saveCheckpoint }: WorkHistoryHostProps) {
  const [open, setOpen] = useState(false);
  const submitted = useLocalSubmittedIfAny();
  const mayPoint = canSave ?? submitted === false;
  const realPort = useMemo(() => port ?? clientTimeMachinePort(), [port]);
  const realClient = useMemo(() => client ?? (createApi() as unknown as ComparisonApi), [client]);
  // Only once the document is known: before that a request is not taken, so it is not kept for later.
  const known = documentId !== "";
  useEffect(() => {
    if (!known) return undefined;
    const search = new URLSearchParams(window.location.search);
    if (search.get("povijest") === "1") setOpen(true);
    // The Mentor card may not be mounted until its drawer opens on phones.
    const group = commentReturn(window.location.search) ? "comments"
      : search.get("usporedi") === "1" && !search.has("povijest") ? "work" : null;
    const frame = group ? window.requestAnimationFrame(() => requestPanel(group)) : null;
    const asked = (event: Event) => {
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener(WORK_HISTORY_EVENT, asked);
    const withdraw = offerWorkHistory();
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      withdraw();
      document.removeEventListener(WORK_HISTORY_EVENT, asked);
    };
  }, [known]);
  const editor = useLocalEditorIfAny();
  // The text now in the editor, in the shape of a saved version's text, read when a comparison is asked for.
  const readCurrent = useCallback((): VersionText => (editor === null || editor.isDestroyed ? { kind: "unreadable" }
    : versionText(JSON.stringify({ doc: editor.getJSON() }))), [editor]);
  if (!known) return null;
  // ED-OGL-20-RUCNA-KOPIJA: Ctrl+S keeps "Ručna kopija" only inside the editor's document (where the tab's unconfirmed
  // changes are known); the teacher's editor does not mount this host, as the sample's mentor makes no copy.
  return <>
    {editor !== null ? <ManualCopyKey documentId={documentId} may={mayPoint} save={saveCheckpoint ?? postTimeMachineCheckpoint} /> : null}
    <WorkHistoryDialog readCurrent={editor === null ? undefined : readCurrent} open={open} onClose={() => setOpen(false)} documentId={documentId}
    port={realPort} client={realClient} replayHref={replayHref} canSave={mayPoint}
    {...(saveCheckpoint === undefined ? {} : { saveCheckpoint })} />
  </>;
}
