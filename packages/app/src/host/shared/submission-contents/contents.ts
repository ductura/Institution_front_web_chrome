// TEH-54: what each submission was made of (pictures, drawings, research attachments, with version and hash),
// fixed by the server at the student's click. Read only, checked against the contract's answer schema.
// A 404 is an older server or a work that is not the caller's: nothing is shown, never an error.
import { useEffect, useState } from "react";

import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import type { ApiCall } from "../api-call";

export type ContentsRoute = "student.submission-contents.get" | "teacher.submission-contents.get";
type Answer = Extract<Awaited<ReturnType<ApiCall<"student.submission-contents.get">>>, { ok: true }>["body"];
export type SubmissionEntry = Answer["submissions"][number];
export type Contents = NonNullable<SubmissionEntry["contents"]>;
export type ContentsRead =
  | { readonly kind: "ready"; readonly submissions: readonly SubmissionEntry[] }
  | { readonly kind: "absent" | "failed" | "session-expired" };

/** `ask` makes the request; the answer's shape is the same on both routes. Never throws. */
export async function readContents(route: ContentsRoute, ask: () => Promise<{ ok: boolean; status: number; body?: unknown }>): Promise<ContentsRead> {
  try {
    const result = await ask();
    if (!result.ok) return { kind: result.status === 404 ? "absent" : result.status === 401 ? "session-expired" : "failed" };
    const schema = migrationContracts[route].responses["200"].content["application/json"].schema as Schema;
    if (result.status !== 200 || !matchesSchema(schema, result.body)) return { kind: "failed" };
    return { kind: "ready", submissions: (result.body as Answer).submissions };
  } catch {
    return { kind: "failed" };
  }
}

export const entryOf = (read: ContentsRead | null, attempt: number, revision: number): SubmissionEntry | undefined =>
  read?.kind === "ready" ? read.submissions.find((s) => s.attempt === attempt && s.revision === revision) : undefined;

export type ContentsState = { readonly read: ContentsRead | null; readonly retry: () => void };

/** Reads once for each `subject` (the history on screen); null asks nothing. */
export function useContents(subject: object | null, read: () => Promise<ContentsRead>): ContentsState {
  const [state, setState] = useState<{ subject: object; read: ContentsRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (subject === null) return;
    let live = true;
    void read().then((next) => { if (live) setState({ subject, read: next }); });
    return () => { live = false; };
    // The subject says what is read; `read` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, attempt]);
  return {
    read: subject !== null && state?.subject === subject ? state.read : null,
    retry: () => { setState(null); setAttempt((n) => n + 1); },
  };
}
