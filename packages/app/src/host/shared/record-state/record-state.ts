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

/** How long the page waits before it asks again while the check still runs, and how many times it asks again. */
const CHECK_AGAIN_MS = 15_000;
const CHECK_AGAIN_MAX = 20;

/** The state of the record of `documentId`; null until it is read. An answer that comes once `current` says no is dropped.
 * While the check still runs it is asked again, so a page left open does not go on saying that it lasts. */
export function useRecordState(documentId: string, current?: () => boolean): RecordState | null {
  const [read, setRead] = useState<{ readonly of: string; readonly state: RecordState | null } | null>(null);
  useEffect(() => {
    if (current && !current()) return;
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const ask = (left: number, before: RecordState | null): void => {
      void readRecordState(documentId).then((answer) => {
        if (!live || (current && !current())) return;
        // A later ask that failed says nothing new: what was read stays.
        const state = answer ?? before;
        setRead({ of: documentId, state });
        if (state?.state === "checking" && left > 0) again = setTimeout(() => ask(left - 1, state), CHECK_AGAIN_MS);
      });
    };
    ask(CHECK_AGAIN_MAX, null);
    return () => { live = false; clearTimeout(again); };
  }, [documentId, current]);
  return read?.of === documentId ? read.state : null;
}
