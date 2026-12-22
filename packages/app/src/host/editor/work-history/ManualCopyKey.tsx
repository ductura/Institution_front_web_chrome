"use client";

// ED-OGL-20-RUCNA-KOPIJA: Ctrl+S keeps "Ručna kopija" of the open work (manual-copy.ts). Mounted by WorkHistoryHost
// only inside the editor's document, so the tab's unconfirmed changes are known; the student's toast says the result.
import { useEffect, useRef } from "react";

import type { CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { useLocalUnconfirmed } from "@/components/editor/LocalDocument";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { listenManualCopyKey } from "./manual-copy";

export type ManualCopyKeyProps = {
  readonly documentId: string;
  /** Whether a copy may be made: false once the work in this tab is submitted. */
  readonly may: boolean;
  readonly save: (documentId: string, name: string) => Promise<CheckpointResult>;
};

export function ManualCopyKey({ documentId, may, save }: ManualCopyKeyProps) {
  const { now } = useLocalUnconfirmed();
  const toast = useStudentToast();
  // The listener stays for the document; what it reads is always the latest render's.
  const latest = useRef({ may, save, now, toast });
  useEffect(() => { latest.current = { may, save, now, toast }; });
  useEffect(() => listenManualCopyKey({
    documentId,
    may: () => latest.current.may,
    unconfirmed: () => latest.current.now(),
    save: (id, name) => latest.current.save(id, name),
    say: (text, tone) => latest.current.toast(text, tone),
  }), [documentId]);
  return null;
}
