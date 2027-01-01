import { useEffect, useState } from "react";

import { readRecordState, type RecordState } from "@/client/record-state";
import { formatDateTimeHr } from "@/lib/i18n/hr";

import { recordStateMessages as t } from "./messages.hr";

/** What a page says about the state; null where there is nothing to tell: no submission, a whole record or no answer. */
export function recordStateText(read: RecordState | null): string | null {
  if (read === null || read.state === "not_submitted" || read.state === "complete") return null;
  if (read.state !== "incomplete") return t[read.state];
  const from = formatDateTimeHr(read.from), to = formatDateTimeHr(read.to);
  return (from === to ? t.incompleteMinute : t.incomplete).replace("{from}", from).replace("{to}", to);
}

/** The state of the record of `documentId`; null until it is read. An answer that comes once `current` says no is dropped. */
export function useRecordState(documentId: string, current?: () => boolean): RecordState | null {
  const [read, setRead] = useState<{ readonly of: string; readonly state: RecordState | null } | null>(null);
  useEffect(() => {
    if (current && !current()) return;
    let live = true;
    void readRecordState(documentId).then((state) => { if (live && (!current || current())) setRead({ of: documentId, state }); });
    return () => { live = false; };
  }, [documentId, current]);
  return read?.of === documentId ? read.state : null;
}
