// Daniel 4. 12. (9): the instructions a task card opens on, from one read of `student.notice.get` per
// assignment, made when the student first opens the card. The semester line reads it for the started works (useGoals).
import { useEffect, useState } from "react";

import { readStudentNotice, type StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import type { NoticeView } from "../../../../../../src/components/student/assignment-notice-read";
import { wholeNumber } from "./format";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";

/** At most this many works are read for the line. */
const MAX_GOALS = 12;

export type Details =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | {
    kind: "ready"; instructions: string | null;
    /** The word range the teacher set; both null when there is none. */
    min: number | null; max: number | null;
    ai: NoticeView["aiPolicy"]; mentor: string | null;
  };

/** The word range as one line, or null when the teacher set none. */
export function wordsLine(min: number | null, max: number | null, range: Readonly<Record<"both" | "min" | "max", string>> = t.mz.range, number = wholeNumber): string | null {
  const text = min !== null && max !== null ? range.both : min !== null ? range.min : max !== null ? range.max : null;
  return text === null ? null : text.replace("{min}", number(min ?? 0)).replace("{max}", number(max ?? 0));
}

export function detailsOf(read: StudentNoticeRead | null): Details {
  if (read === null) return { kind: "loading" };
  if (read.kind !== "available") return { kind: "unavailable" };
  const text = read.view.instructions.trim();
  return {
    kind: "ready", instructions: text === "" ? null : text,
    min: read.view.wordMin, max: read.view.wordMax, ai: read.view.aiPolicy, mentor: "mentorName" in read.view && typeof read.view.mentorName === "string" ? read.view.mentorName : null,
  };
}

type Reader = (assignmentId: string) => Promise<StudentNoticeRead>;
const cache = new Map<string, Promise<StudentNoticeRead>>();

/** One read per assignment while the page lives; a failed read is asked again the next time the card opens. */
export function detailsOnce(assignmentId: string, read: Reader = readStudentNotice): Promise<StudentNoticeRead> {
  const known = cache.get(assignmentId);
  if (known) return known;
  const pending = read(assignmentId).catch((): StudentNoticeRead => ({ kind: "unavailable" })).then((result) => {
    if (result.kind !== "available" && cache.get(assignmentId) === pending) cache.delete(assignmentId);
    return result;
  });
  cache.set(assignmentId, pending);
  return pending;
}

/** Test seam: forget every read. */
export function forgetDetails(): void {
  cache.clear();
}

/** The word goal (the least, or else the most, words the teacher set) of each started work with a known count. */
export function useGoals(rows: readonly TaskRow[]): ReadonlyMap<string, number> {
  const ids = rows.filter((row) => row.kind === "rad" && row.words !== undefined).slice(0, MAX_GOALS).map((row) => row.id).join(" ");
  const [goals, setGoals] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    if (ids === "") return;
    let live = true;
    for (const id of ids.split(" ")) {
      void detailsOnce(id).then((read) => {
        const goal = read.kind === "available" ? read.view.wordMin ?? read.view.wordMax : null;
        if (live && goal !== null && goal > 0) setGoals((known) => new Map(known).set(id, goal));
      });
    }
    return () => { live = false; };
  }, [ids]);
  return goals;
}

/** The card's instructions once it is open; nothing is read while it stays closed. */
export function useDetails(assignmentId: string, open: boolean, attempt = 0): Details {
  const [read, setRead] = useState<{ assignmentId: string; attempt: number; result: StudentNoticeRead } | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void detailsOnce(assignmentId).then((result) => { if (live) setRead({ assignmentId, attempt, result }); });
    return () => { live = false; };
  }, [assignmentId, open, attempt]);
  return detailsOf(open && read?.assignmentId === assignmentId && read.attempt === attempt ? read.result : null);
}
