"use client";

// The editor's note under "Predaja rada" once the deadline has passed: the same sentence step 4 of the submission
// says, and only when the server's rule (or the teacher's exception for this student) still takes the work.
// Nothing is read before the deadline; a read that fails leaves no note, and the submission dialog says the rest.
import { useEffect, useState } from "react";

import styles from "../../../editor/work/review/Review.module.css";
import { lateLine, type Timing } from "./timing";
import { timingForWork } from "./timing-for";

type Props = { readonly assignmentId: string; readonly workState: string; readonly dueAt: string; readonly extendedDueAt: string | null };

/** The longest wait setTimeout keeps; a deadline farther away than that is not reached in one sitting. */
const LONGEST_WAIT = 2 ** 31 - 1;

export function lateNote(timing: Timing): string | null {
  return timing.kind === "exception" || (timing.kind === "late" && timing.allowed === true) ? lateLine(timing) : null;
}

/** How long until the next of these moments passes; null when none is ahead. */
export function untilNext(moments: readonly (string | null)[], now: number): number | null {
  const ahead = moments.map((iso) => iso ?? "").map((iso) => Date.parse(iso) - now).filter((ms) => ms >= 0);
  return ahead.length === 0 ? null : Math.min(...ahead) + 1;
}

export function LateNote({ assignmentId, workState, dueAt, extendedDueAt }: Props) {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      void timingForWork(assignmentId, workState, dueAt, extendedDueAt).then((timing) => {
        if (!live) return;
        setNote(lateNote(timing));
        // The page can stay open over the deadline, or over the end of the teacher's exception: then it looks again.
        const wait = untilNext([dueAt, extendedDueAt, timing.kind === "exception" ? timing.until : null], Date.now());
        if (wait !== null && wait <= LONGEST_WAIT) timer = setTimeout(look, wait);
      });
    };
    look();
    return () => { live = false; clearTimeout(timer); };
  }, [assignmentId, workState, dueAt, extendedDueAt]);
  return note === null ? null : <p className={styles.note} role="note">{note}</p>;
}
