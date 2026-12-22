// NF-N-OBRAZ-WEB: the bulk publication of prepared levels, over the transport the page gives (createApi's).
//   teacher.assignment-rubric.get              -> version (the version the marks are published against)
//   teacher.assessment-publications.post       { rubricVersion, works: [{ documentId, feedback }], expectedSubmissionIds } -> publications, in the order sent
//     expectedSubmissionIds: one per work, the submission the teacher was shown (null: none); one that is no longer current refuses all (409)
// A state is shown only from an answer that names every work asked, in order (B-6). No network primitive here.
export const OBJAVA_MAX = 50;

export type ObjavaCall = (
  id: "teacher.assignment-rubric.get" | "teacher.assessment-publications.post",
  input: { readonly params?: Readonly<Record<string, string>>; readonly query?: undefined; readonly body?: unknown },
) => Promise<{ ok: true; status: number; body: unknown } | { ok: false; status: number; code: string }>;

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

/** Never throws. `documentIds` are the works to publish (1..50, no repeats); `expectedSubmissionIds` follow the same order. */
export async function publishPrepared(call: ObjavaCall, assignmentId: string, documentIds: readonly string[],
  expectedSubmissionIds: readonly (string | null)[]): Promise<ObjavaOutcome> {
  if (expectedSubmissionIds.length !== documentIds.length || documentIds.length < 1 || documentIds.length > OBJAVA_MAX || new Set(documentIds).size !== documentIds.length) return { kind: "greska", code: "invalid" };
  try {
    const rubric = await call("teacher.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!rubric.ok) return refusal(rubric.status, rubric.code);
    const version = isRecord(rubric.body) ? rubric.body.version : undefined;
    if (typeof version !== "number" || !Number.isInteger(version)) return UNKNOWN;
    const sent = await call("teacher.assessment-publications.post", {
      params: { assignmentId }, query: undefined,
      body: { rubricVersion: version, works: documentIds.map((documentId) => ({ documentId, feedback: null })), expectedSubmissionIds: [...expectedSubmissionIds] },
    });
    if (!sent.ok) return refusal(sent.status, sent.code);
    const list = isRecord(sent.body) && Array.isArray(sent.body.publications) ? (sent.body.publications as unknown[]) : null;
    if (sent.status !== 200 || list === null || list.length !== documentIds.length) return UNKNOWN;
    const published = new Map<string, string>();
    for (const [i, item] of list.entries()) {
      const publication = isRecord(item) && isRecord(item.publication) ? item.publication : null;
      if (!isRecord(item) || item.documentId !== documentIds[i] || publication === null
        || typeof publication.publishedAt !== "string" || Number.isNaN(Date.parse(publication.publishedAt))) return UNKNOWN;
      published.set(documentIds[i]!, publication.publishedAt);
    }
    return { kind: "odgovor", published };
  } catch {
    return UNKNOWN;
  }
}
