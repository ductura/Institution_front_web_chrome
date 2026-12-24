// NF-N-OBRAZ-WEB: the bulk publication of prepared levels, over the transport the page gives (createApi's).
//   teacher.assignment-rubric.get              -> version (the version the marks are published against)
//   teacher.assessment-publications.post       { rubricVersion, works: [{ documentId, feedback }], expectedSubmissionIds, requestKey } -> publications, in the order sent
//     expectedSubmissionIds: one per work, the submission the teacher was shown (null: none); one that is no longer current refuses all (409)
// A state is shown only from an answer that names every work asked, in order (B-6). No network primitive here.
import type { ApiResult } from "@/client/api";
import type { ApiCall } from "../../../shared/api-call";
import { publicationOrder } from "../../work/rubric/publication-order";
import { settleWrite, type WriteOutcome } from "../../../shared/actions/write-outcome";
export const OBJAVA_MAX = 50;

export type ObjavaCall = ApiCall<"teacher.assignment-rubric.get" | "teacher.assessment-publications.post">;

export type ObjavaOutcome =
  | { readonly kind: "odgovor"; readonly published: ReadonlyMap<string, string> }
  /** `unconfirmed`: this attempt was refused, but the one before it, whose answer was lost, may be published. */
  | { readonly kind: "session-expired"; readonly unconfirmed?: true }
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" | "conflict" | "not_sent"; readonly unconfirmed?: true }
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;
const NOT_SENT = { kind: "greska", code: "not_sent" } as const;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const refusal = (status: number, code: string): Exclude<ObjavaOutcome, { kind: "odgovor" | "nepoznato" }> => {
  switch (status) {
    case 401: return { kind: "session-expired" };
    case 403: case 404: return { kind: "greska", code: "not_found" };
    case 409: return { kind: "greska", code: "conflict" };
    case 400: case 413: case 415: case 422: return { kind: "greska", code: "invalid" };
    // An answer that leaves the outcome unknown never gets here (`settleWrite`), so nothing was published.
    default: return code === "client_rejected" ? { kind: "greska", code: "invalid" } : NOT_SENT;
  }
};

type Body = { rubricVersion: number; works: { documentId: string; feedback: null }[]; expectedSubmissionIds: (string | null)[]; requestKey: string };
type Sent = ApiResult<"teacher.assessment-publications.post">;

/**
 * The requests whose answer was lost, whole. Trying again repeats one as it was, rubric version included: a version read
 * anew would be other content under the same key, a 409 for works that are published. They live as long as the
 * page: the levels are not in the request, so after the teacher went to change them the next publication is a new one.
 * `orders` (see `publicationOrder`) end the repeating once another publication of one of the works was sent.
 */
type Lost = { readonly assignmentId: string; readonly orders: string; readonly body: Body };
export type Unanswered = { requests: readonly Lost[] };
const MAX_LOST = 20;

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

/** Never throws. `documentIds` are the works to publish (1..50, no repeats); `expectedSubmissionIds` follow the same order. */
export async function publishPrepared(call: ObjavaCall, assignmentId: string, documentIds: readonly string[],
  expectedSubmissionIds: readonly (string | null)[], unanswered: Unanswered = { requests: [] }): Promise<ObjavaOutcome> {
  const asked = new Set(documentIds);
  if (expectedSubmissionIds.length !== documentIds.length || documentIds.length < 1 || documentIds.length > OBJAVA_MAX || asked.size !== documentIds.length) return { kind: "greska", code: "invalid" };
  // The submissions belong to what is published: the same works with another submission are another publication.
  const works = JSON.stringify([assignmentId, documentIds.map((id, i) => [id, expectedSubmissionIds[i]]).sort()]);
  const orders = JSON.stringify([...asked].sort().map((id) => [id, publicationOrder(id, works)]));
  const lost = unanswered.requests.find((one) => one.assignmentId === assignmentId && one.orders === orders);
  let request = lost;
  try {
    if (request === undefined) {
      const rubric = await call("teacher.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
      if (!rubric.ok) return refusal(rubric.status, rubric.code);
      const version = isRecord(rubric.body) ? rubric.body.version : undefined;
      if (typeof version !== "number" || !Number.isInteger(version)) return NOT_SENT;
      request = { assignmentId, orders, body: { rubricVersion: version, works: documentIds.map((documentId) => ({ documentId, feedback: null })), expectedSubmissionIds: [...expectedSubmissionIds], requestKey: crypto.randomUUID() } };
    }
    const { body } = request;
    const outcome: WriteOutcome<Sent> = await settleWrite(
      () => call("teacher.assessment-publications.post", { params: { assignmentId }, query: undefined, body }),
      { expected: (answer) => publishedOf(answer.status, answer.body, body) !== null });
    const others = unanswered.requests.filter((one) => one !== lost);
    if (outcome.kind === "unconfirmed") {
      unanswered.requests = [...others, request].slice(-MAX_LOST);
      return UNKNOWN;
    }
    // A 401, 403 or 429 says nothing about the earlier attempt whose answer was lost, so that request is kept.
    if (outcome.kind === "done" || outcome.status === 409 || outcome.status === 422) unanswered.requests = others;
    if (outcome.kind === "refused") {
      if (lost === undefined) return refusal(outcome.status, outcome.code);
      return outcome.status === 429 ? UNKNOWN : { ...refusal(outcome.status, outcome.code), unconfirmed: true };
    }
    return { kind: "odgovor", published: publishedOf(outcome.result.status, outcome.result.body, body)! };
  } catch {
    // `settleWrite` does not throw: only reading the version can, and then nothing was sent.
    return NOT_SENT;
  }
}
