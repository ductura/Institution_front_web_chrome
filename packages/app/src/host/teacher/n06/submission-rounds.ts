import { createApi, type ApiOptions } from "@/client/api";

export type Round = {
  submissionId: string; revision: number; attempt: number; readable: boolean;
  /** Both null while names are hidden: the server withholds when the paper was handed in. */
  at: string | null; afterDeadline: boolean | null;
};

type Read<T> = { kind: "ready"; data: T } | { kind: "unavailable" | "signedOut" };
const failed = (status = 0) => ({ kind: status === 401 ? "signedOut" as const : "unavailable" as const });

/** Rounds without a time: their submission id is a label, the same one the other routes give while names are hidden. */
function withheldRounds(events: readonly { kind: "submission" | "withdrawal"; attempt: number; revision: number; submissionId: string }[]): Read<Round[]> {
  const withdrawn = new Set(events.filter(event => event.kind === "withdrawal").map(event => event.submissionId));
  const submitted = events.filter(event => event.kind === "submission" && !withdrawn.has(event.submissionId))
    .sort((a, b) => b.attempt - a.attempt);
  if (new Set(submitted.map(event => event.attempt)).size !== submitted.length) return failed();
  if (new Set(submitted.map(event => event.submissionId)).size !== submitted.length) return failed();
  const revisions = new Set<number>();
  return { kind: "ready", data: submitted.map(({ submissionId, revision, attempt }) => {
    const readable = !revisions.has(revision);
    revisions.add(revision);
    return { submissionId, revision, attempt, at: null, afterDeadline: null, readable };
  }) };
}

// The work's version feed contains at most one submission. Attempts are scoped to
// the student and assignment. Never use a document's saved drafts as earlier rounds.
export async function readRounds(documentId: string, assignmentId: string, options?: ApiOptions): Promise<Read<Round[]>> {
  try {
    const call = createApi(options);
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!work.ok) return failed(work.status);
    if (work.body.documentId !== documentId || work.body.assignmentId !== assignmentId) return failed();
    const { studentId } = work.body;
    const history = await call("teacher.submission-history.get", {
      params: { assignmentId, studentId }, query: undefined, body: undefined,
    });
    let events;
    if (history.ok) events = history.body.events;
    else {
      // The first route answers 503 while names are hidden; the third one names no student then.
      if (history.status !== 503) return failed(history.status);
      const third = await call("teacher.submission-history-third.get", {
        params: { assignmentId, studentId }, query: undefined, body: undefined,
      });
      if (!third.ok) return failed(third.status);
      if (third.body.withheld) return withheldRounds(third.body.events);
      events = third.body.events;
    }
    if (new Set(events.map(event => event.id)).size !== events.length) return failed();
    const withdrawn = new Set(events.filter(e => e.kind === "withdrawal").map(e => e.submissionId));
    const seen = new Set<string>();
    const attempts = new Set<number>();
    const revisions = new Set<number>();
    const data: Round[] = [];
    // The version endpoint resolves a repeated revision to its latest non-withdrawn attempt.
    for (const event of [...events].sort((a, b) => b.attempt - a.attempt)) {
      if (event.kind !== "submission" || withdrawn.has(event.submissionId)) continue;
      const { submissionId, revision, attempt, at, afterDeadline } = event;
      if (seen.has(submissionId) || attempts.has(attempt)) return failed();
      seen.add(submissionId);
      attempts.add(attempt);
      const payload = event.receipt?.payload;
      if (payload && (payload.documentId !== documentId || payload.assignmentId !== assignmentId ||
        payload.principalId !== studentId || payload.submissionId !== submissionId || payload.revision !== revision)) return failed();
      data.push({ submissionId, revision, attempt, at, afterDeadline, readable: !revisions.has(revision) });
      revisions.add(revision);
    }
    return { kind: "ready", data };
  } catch { return failed(); }
}

export async function readRound(documentId: string, round: Round, options?: ApiOptions): Promise<Read<string>> {
  if (!round.readable) return failed();
  try {
    const answer = await createApi(options)("teacher.work.submission-version.get", {
      params: { documentId, revision: String(round.revision) }, query: undefined, body: undefined,
    });
    if (!answer.ok) return failed(answer.status);
    if (answer.body.revision !== round.revision || answer.body.round !== round.attempt) return failed();
    return { kind: "ready", data: answer.body.document };
  } catch { return failed(); }
}
