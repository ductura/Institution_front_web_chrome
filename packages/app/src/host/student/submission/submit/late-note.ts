"use client";

// The second line of the editor's "Predaja rada" row once the deadline has passed, only when the server's rule (or the
// teacher's exception for this student) still takes the work. The date and what a late submission is marked as are said
// in the submission dialog. Nothing is read before the deadline; a read that fails leaves the row as it was.
import { useEffect, useState } from "react";

import { submitText as t } from "./messages.hr";
import type { Timing } from "./timing";
import { timingForWork } from "./timing-for";

/** The longest wait setTimeout keeps; wake again for deadlines farther away. */
const LONGEST_WAIT = 2 ** 31 - 1;

export function lateNote(timing: Timing): string | null {
  return timing.kind === "exception" || (timing.kind === "late" && timing.allowed === true) ? t.lateStillOpen : null;
}

/** How long until the next of these moments passes; null when none is ahead. */
export function untilNext(moments: readonly (string | null)[], now: number): number | null {
  const ahead = moments.map((iso) => iso ?? "").map((iso) => Date.parse(iso) - now).filter((ms) => ms >= 0);
  return ahead.length === 0 ? null : Math.min(...ahead) + 1;
}

/** The hook for one work, as `beforeSubmissionFor`: the page builds its rows outside a component. */
export function lateNoteFor(assignmentId: string, workState: string, dueAt: string, extendedDueAt: string | null): () => string | null {
  return function useLateNote() {
    const [note, setNote] = useState<string | null>(null);
    useEffect(() => {
      let live = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const look = () => {
        void timingForWork(assignmentId, workState, dueAt, extendedDueAt, () => live).then((timing) => {
          if (!live) return;
          const now = Date.now();
          // A separate late exception must still be in the future. An extended
          // deadline itself is inclusive, as in submitStageOf.
          const expiry = timing.kind === "exception" ? Date.parse(timing.until) : null;
          const separate = expiry !== null && expiry !== Date.parse(extendedDueAt ?? "");
          const wait = separate ? expiry - now : untilNext([dueAt, extendedDueAt], now);
          const expired = expiry !== null && (separate ? expiry <= now : expiry < now);
          setNote(expired ? null : lateNote(timing));
          if (wait !== null && wait > 0) timer = setTimeout(() => {
            // Do not retain an expired invitation while a new answer is pending.
            setNote(null);
            look();
          }, Math.min(wait, LONGEST_WAIT));
        });
      };
      look();
      return () => { live = false; clearTimeout(timer); };
    }, []);
    return note;
  };
}
