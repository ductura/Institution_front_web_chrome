// NF-N-OBRAZ-WEB: the bulk publication of prepared levels, over the transport the page gives (createApi's).
//   teacher.assignment-rubric.get              -> version (the version the marks are published against)
//   teacher.assessment-publications.post       { rubricVersion, works: [{ documentId, feedback }], requestKey } -> publications, in the order sent
// A state is shown only from an answer that names every work asked, in order (B-6). No network primitive here.
import type { ApiResult } from "@/client/api";
import type { ApiCall } from "../../../shared/api-call";
import { settleWrite, type WriteOutcome } from "../../../shared/actions/write-outcome";
export const OBJAVA_MAX = 50;

export type ObjavaCall = ApiCall<"teacher.assignment-rubric.get" | "teacher.assessment-publications.post">;

export type ObjavaOutcome =
  | { readonly kind: "odgovor"; readonly published: ReadonlyMap<string, string> }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" | "conflict" }
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const refusal = (status: number, code: string): ObjavaOutcome => {
  switch (status) {
    case 401: return { kind: "session-expired" };
    case 403: case 404: return { kind: "greska", code: "not_found" };
    case 409: return { kind: "greska", code: "conflict" };
    case 400: case 413: case 415: case 422: return { kind: "greska", code: "invalid" };
    default: return code === "client_rejected" ? { kind: "greska", code: "invalid" } : UNKNOWN;
  }
};

type Body = { rubricVersion: number; works: { documentId: string; feedback: null }[]; requestKey: string };
type Sent = ApiResult<"teacher.assessment-publications.post">;

/**
 * The request whose answer was lost, whole. Trying again repeats it as it was, rubric version included: a version read
 * anew would be other content under the same key, a 409 for works that are published. It lives as long as the page:
 * the levels are not in the request, so after the teacher went to change them the next publication is a new one.
 */
export type Unanswered = { current: { readonly assignmentId: string; readonly body: Body } | null };

/** The dates of the works sent, or null when the answer does not name every one of them in order. */
function publishedOf(status: number, answer: unknown, body: Body): ReadonlyMap<string, string> | null {
  const list = isRecord(answer) && Array.isArray(answer.publications) ? (answer.publications as unknown[]) : null;
  if (status !== 200 || list === null || list.length !== body.works.length) return null;
  const published = new Map<string, string>();
  for (const [i, item] of list.entries()) {
    const publication = isRecord(item) && isRecord(item.publication) ? item.publication : null;
    const { documentId } = body.works[i]!;
    if (!isRecord(item) || item.documentId !== documentId || publication === null
      || typeof publication.publishedAt !== "string" || Number.isNaN(Date.parse(publication.publishedAt))) return null;
    published.set(documentId, publication.publishedAt);
  }
  return published;
}

/** Never throws. `documentIds` are the works to publish (1..50, no repeats). */
export async function publishPrepared(call: ObjavaCall, assignmentId: string, documentIds: readonly string[], unanswered: Unanswered = { current: null }): Promise<ObjavaOutcome> {
  const asked = new Set(documentIds);
  if (documentIds.length < 1 || documentIds.length > OBJAVA_MAX || asked.size !== documentIds.length) return { kind: "greska", code: "invalid" };
  const lost = unanswered.current;
  const again = lost !== null && lost.assignmentId === assignmentId && lost.body.works.length === asked.size && lost.body.works.every((w) => asked.has(w.documentId));
  try {
    let request = lost;
    if (!again) {
      const rubric = await call("teacher.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
      if (!rubric.ok) return refusal(rubric.status, rubric.code);
      const version = isRecord(rubric.body) ? rubric.body.version : undefined;
      if (typeof version !== "number" || !Number.isInteger(version)) return UNKNOWN;
      request = { assignmentId, body: { rubricVersion: version, works: documentIds.map((documentId) => ({ documentId, feedback: null })), requestKey: crypto.randomUUID() } };
    }
    const { body } = request!;
    const outcome: WriteOutcome<Sent> = await settleWrite(
      () => call("teacher.assessment-publications.post", { params: { assignmentId }, query: undefined, body }),
      { expected: (answer) => publishedOf(answer.status, answer.body, body) !== null });
    if (outcome.kind === "unconfirmed") {
      unanswered.current = request;
      return UNKNOWN;
    }
    // A 401, 403 or 429 says nothing about the earlier attempt whose answer was lost, so that request is kept.
    if (again && (outcome.kind === "done" || outcome.status === 409 || outcome.status === 422)) unanswered.current = null;
    if (outcome.kind === "refused") return refusal(outcome.status, outcome.code);
    return { kind: "odgovor", published: publishedOf(outcome.result.status, outcome.result.body, body)! };
  } catch {
    return UNKNOWN;
  }
}
