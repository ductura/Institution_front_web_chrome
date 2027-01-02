"use client";

// The submitted versions on the track and in the list. The server's history of submissions names a revision of the work, and
// every revision is one segment of its record (the commit writes both together, revision 0 is the empty work), so a version stands
// at the last change of its own segment. Nothing here reads or changes the record.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createApi } from "@/client/api";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { readRevisionDue } from "@/client/revision-due";

import type { WorkContext } from "../n06/task-context";
import { readSubmissionHistory } from "../submissions/history/contract";
import { readContext } from "../work/review/read";
import { replayStart } from "./start";

/** What the replay needs of one entry of the history, the student's or the teacher's. */
export type SubmissionEvent = { readonly kind: "submission" | "withdrawal"; readonly documentId?: string; readonly attempt: number; readonly submissionId: string; readonly revision: number; readonly at?: string };
/** The number of the submitted version by the change it ends with. */
export type Submissions = ReadonlyMap<number, number>;
export type ReadSubmissions = () => Promise<readonly SubmissionEvent[]>;

export const NO_EVENTS: readonly SubmissionEvent[] = [];

/**
 * Whether a submitted version still stands: one that was neither withdrawn nor sent back for rework after it was
 * submitted. While it does, the student's explanations stay as they are.
 */
export function standingSubmission(events: readonly SubmissionEvent[], returnedAt: string | null): boolean {
  const withdrawn = new Set(events.flatMap((e) => (e.kind === "withdrawal" ? [e.submissionId] : [])));
  return events.some((e) => e.kind === "submission" && !withdrawn.has(e.submissionId)
    && (returnedAt === null || Date.parse(e.at ?? "") > Date.parse(returnedAt)));
}

export type SubmissionAccess = "checking" | "unavailable" | "closed" | "open";
export type StudentHistory = () => Promise<readonly SubmissionEvent[] | null>;

/** A failed or pending history read cannot establish that the work is still editable.
 * The same checked history supplies the student's submission marks and the lock. */
export function useStudentSubmissions(read: StudentHistory | undefined, documentId: string, ready: boolean,
  current: () => boolean, refresh: number, due = readRevisionDue) {
  const request = useMemo(() => ({ read, documentId, ready, current, refresh, due }), [read, documentId, ready, current, refresh, due]);
  const [result, setResult] = useState<{ request: typeof request; events: readonly SubmissionEvent[]; access: SubmissionAccess } | null>(null);
  useEffect(() => {
    if (!ready || !current()) return;
    let live = true;
    const valid = () => live && current();
    const update = (access: SubmissionAccess, events = NO_EVENTS) => {
      if (valid()) setResult({ request, access, events });
    };
    void (async () => {
      const history = await read?.();
      if (!valid()) return;
      if (!history) return update("unavailable");
      const events = history.filter(e => e.documentId === undefined || e.documentId === documentId);
      if (!standingSubmission(events, null)) return update("open", events);
      update("checking", events);
      const answer = await due(documentId);
      if (!valid()) return;
      if (answer.kind !== "ready") return update("unavailable", events);
      const at = answer.returned?.returnedAt ?? null;
      if (at !== null && (!Number.isFinite(Date.parse(at)) || events.some(e => e.kind === "submission" && !Number.isFinite(Date.parse(e.at ?? ""))))) {
        return update("unavailable", events);
      }
      update(standingSubmission(events, at) ? "closed" : "open", events);
    })().catch(() => update("unavailable"));
    return () => { live = false; };
  }, [request, read, documentId, ready, current, due]);
  return result?.request === request && current() ? result : { events: NO_EVENTS, access: "checking" as const };
}

/**
 * Where each submitted version ends, in the record's own steps. A withdrawn version is left out, and so is one that cannot be
 * placed: with no change of its own, past the record, or of a record that begins after the work did. A record pinned to a
 * submitted revision ends with it by itself; without a history that revision is the one mark there is.
 */
export function submissionSteps(events: readonly SubmissionEvent[], record: Pick<Extract<ReplayPlayer, { ok: true }>, "entries" | "total">, pinned: number | null): Submissions {
  const steps = new Map<number, number>();
  if (record.total === 0) return steps;
  if (events.length === 0) return pinned === null ? steps : steps.set(record.total, pinned);
  const withdrawn = new Set(events.flatMap((e) => (e.kind === "withdrawal" ? [e.submissionId] : [])));
  const later = record.entries.some((e) => e.entry === "gap" && e.gap === "starts_later");
  const changes = record.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  for (const e of events) {
    if (e.kind !== "submission" || withdrawn.has(e.submissionId)) continue;
    const at = e.revision === pinned ? record.total : later ? undefined : replayStart({ kind: "revision", revision: e.revision }, changes, [])?.index;
    if (at !== undefined) steps.set(at, Math.max(e.attempt, steps.get(at) ?? 0));
  }
  return steps;
}

/** The history once the record is on the page; until then, and when it cannot be read, there is none and the replay goes on. */
export function useSubmissions(read: ReadSubmissions | undefined, documentId: string, ready: boolean, current: () => boolean): readonly SubmissionEvent[] {
  const [events, setEvents] = useState(NO_EVENTS);
  useEffect(() => {
    setEvents(NO_EVENTS);
    if (read === undefined || !ready || !current()) return;
    let live = true;
    void read().then((next) => { if (live && current()) setEvents(next.filter((e) => e.documentId === undefined || e.documentId === documentId)); }, () => undefined);
    return () => { live = false; };
  }, [read, documentId, ready, current]);
  return events;
}

/** The teacher's history of one student's submissions; none when it cannot be read. */
export async function readTeacherSubmissions(assignmentId: string, studentId: string): Promise<readonly SubmissionEvent[]> {
  const read = await readSubmissionHistory(createApi(), assignmentId, studentId);
  return read.kind === "ready" ? read.events : NO_EVENTS;
}

/**
 * The teacher's reading of the work for the line under the title (as readWorkContext does), kept so that the history can name the
 * same assignment and student without asking for the work again.
 */
export function useWorkReading(): { readCrumb: (documentId: string) => Promise<WorkContext | null>; readHistory: ReadSubmissions } {
  const work = useRef<Promise<{ assignmentId: string; studentId: string; studentName: string | null } | null>>(Promise.resolve(null));
  const readCrumb = useCallback(async (documentId: string) => {
    work.current = createApi()("teacher.work.get", { params: { documentId }, query: undefined, body: undefined })
      .then((read) => (read.ok && read.body.documentId === documentId ? read.body : null), () => null);
    const found = await work.current;
    if (found === null) return null;
    return { studentName: found.studentName, context: await readContext(found.assignmentId).catch(() => null) };
  }, []);
  const readHistory = useCallback(async () => {
    const found = await work.current;
    return found === null ? NO_EVENTS : readTeacherSubmissions(found.assignmentId, found.studentId);
  }, []);
  return { readCrumb, readHistory };
}
