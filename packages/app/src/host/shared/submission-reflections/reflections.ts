// EF-14: the student's optional reflection beside one submission, tied to its attempt, revision and comments.
// Read only, checked against the contract's answer schema. A 404 is an older server or a work that is not the
// caller's: nothing is shown and nothing is offered, never an error.
import { useEffect, useState } from "react";

import { listComments, type CommentThread } from "../../../../../../src/client/comments";
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import type { ApiCall } from "../api-call";

export type ReflectionsRoute = "student.submission-reflections.get" | "teacher.submission-reflections.get";
type Answer = Extract<Awaited<ReturnType<ApiCall<"student.submission-reflections.get">>>, { ok: true }>["body"];
export type Reflection = Answer["reflections"][number];
export type ReflectionsRead =
  | { readonly kind: "ready"; readonly reflections: readonly Reflection[] }
  | { readonly kind: "absent" | "failed" | "session-expired" };

/** `ask` makes the request; the answer's shape is the same on both routes. Never throws. */
export async function readReflections(route: ReflectionsRoute, ask: () => Promise<{ ok: boolean; status: number; body?: unknown }>): Promise<ReflectionsRead> {
  try {
    const result = await ask();
    if (!result.ok) return { kind: result.status === 404 ? "absent" : result.status === 401 ? "session-expired" : "failed" };
    const schema = migrationContracts[route].responses["200"].content["application/json"].schema as Schema;
    if (result.status !== 200 || !matchesSchema(schema, result.body)) return { kind: "failed" };
    return { kind: "ready", reflections: (result.body as Answer).reflections };
  } catch {
    return { kind: "failed" };
  }
}

export const reflectionOf = (read: ReflectionsRead | null, attempt: number, revision: number): Reflection | undefined =>
  read?.kind === "ready" ? read.reflections.find((r) => r.attempt === attempt && r.revision === revision) : undefined;

export type ReflectionsState = { readonly read: ReflectionsRead | null; readonly reload: () => void };

/** Reads once for each `subject` (the history on screen); null asks nothing. What is shown stays while it is read again. */
export function useReflections(subject: object | null, read: () => Promise<ReflectionsRead>): ReflectionsState {
  const [state, setState] = useState<{ subject: object; read: ReflectionsRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (subject === null) return;
    let live = true;
    void read().then((next) => {
      // A list that was read stays if reading it again fails: a text beside it must not leave the screen.
      if (live) setState((last) => last?.subject === subject && last.read.kind === "ready" && next.kind !== "ready" ? last : { subject, read: next });
    });
    return () => { live = false; };
    // The subject says what is read; `read` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, attempt]);
  return { read: subject !== null && state?.subject === subject ? state.read : null, reload: () => setAttempt((n) => n + 1) };
}

/** The comments of the work, or why they are not here; null while they are read or nobody needs them. */
export type Threads = readonly CommentThread[] | "unread" | null;
export type ThreadsReader = typeof listComments;

/** `round` asks again: the list changed since it was read. */
export function useThreads(documentId: string | undefined, wanted: boolean, round = 0, list: ThreadsReader = listComments): Threads {
  const [state, setState] = useState<{ documentId: string; threads: Threads } | null>(null);
  useEffect(() => {
    if (documentId === undefined || !wanted) return;
    let live = true;
    void list(documentId, () => live).catch(() => null).then((answer) => {
      if (live) setState({ documentId, threads: answer?.kind === "ok" ? answer.threads : "unread" });
    });
    return () => { live = false; };
  }, [documentId, wanted, round, list]);
  return documentId === undefined ? "unread" : state?.documentId === documentId ? state.threads : null;
}

const SHOWN = 120;
/** "Komentar 3: Dodaj izvor…", or only the number of a comment whose text was removed. */
export function threadLine(thread: CommentThread, word: string): string {
  const body = [...(thread.comments[0]?.body ?? "").replace(/\s+/g, " ").trim()];
  const name = word.replace("{n}", String(thread.number));
  return body.length === 0 ? name : `${name}: ${body.length > SHOWN ? `${body.slice(0, SHOWN).join("").trimEnd()}…` : body.join("")}`;
}
