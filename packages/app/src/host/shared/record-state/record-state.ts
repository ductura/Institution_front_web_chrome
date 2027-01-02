import { useEffect, useState } from "react";

import { readRecordState, type RecordState } from "@/client/record-state";
import { formatDateTimeHr } from "@/lib/i18n/hr";

import { recordStateMessages as t } from "./messages.hr";

/** What a page says about the state; null where there is nothing to tell: no submission, a whole record or no answer. */
export function recordStateText(read: RecordState | null | undefined): string | null {
  if (read === undefined || read === null || read.state === "not_submitted" || read.state === "complete") return null;
  if (read.state !== "incomplete") return t[read.state];
  const from = formatDateTimeHr(read.from), to = formatDateTimeHr(read.to);
  return (from === to ? t.incompleteMinute : t.incomplete).replace("{from}", from).replace("{to}", to);
}

/** How long the page waits before it asks again while the check still runs, and how many times it asks again. */
const CHECK_AGAIN_MS = 15_000;
const CHECK_AGAIN_MAX = 20;
const CHECK_LATER_MS = 60_000;

/** The state of the record of `documentId`; undefined while the first read is pending, null if it failed. An answer that comes once `current` says no is dropped.
 * While the check still runs it is asked again, so a page left open does not go on saying that it lasts. */
export function useRecordState(documentId: string, current?: () => boolean, view: "submission" | "replay" = "submission"): RecordState | null | undefined {
  const [read, setRead] = useState<{ readonly of: string; readonly state: RecordState | null } | null>(null);
  useEffect(() => {
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const ask = (left: number, before: RecordState | null): void => {
      if (!live || (current && !current())) return;
      void readRecordState(documentId).then((answer) => {
        if (!live || (current && !current())) return;
        // A later ask that failed says nothing new: what was read stays.
        const state = answer ?? before;
        setRead({ of: documentId, state });
        // The replay waits for this result, so slow down after five minutes instead of stranding the reader.
        if (state?.state === "checking" && (left > 0 || view === "replay")) {
          again = setTimeout(() => ask(Math.max(0, left - 1), state), left > 0 ? CHECK_AGAIN_MS : CHECK_LATER_MS);
        }
      });
    };
    ask(CHECK_AGAIN_MAX, null);
    return () => { live = false; clearTimeout(again); };
  }, [documentId, current, view]);
  return read?.of === documentId ? read.state : undefined;
}
