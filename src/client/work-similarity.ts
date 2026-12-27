// PODUDARNOST (D-260): the similarity check of a work. The check belongs to the server; here it is only read and
// started. "off" is an answer, not a failure: the server has no such check, and the page then does not exist.
import { createApi, SERVER_PREFIX, type ApiOptions } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";

export type SimilarityState = MigrationOperations["work.similarity.get"]["success"]["body"];
export type SimilarityReport = Extract<SimilarityState, { state: "done" }>["report"];
export type SimilarityMatch = SimilarityReport["matches"][number];
export type SimilaritySource = SimilarityReport["sources"][number];

export type SimilarityDone = Extract<SimilarityState, { state: "done" }>;
/** A source the teacher left out of the share, with the reason; the student reads the same record. */
export type SimilarityExclusion = SimilarityDone["exclusions"][number];
export type SimilarityExclusionReason = SimilarityExclusion["reason"];

export type SimilarityRead =
  | { readonly kind: "ready"; readonly value: SimilarityState }
  | { readonly kind: "signedOut" | "notFound" | "unavailable" };
export type SimilarityStart = "started" | "wait" | "signedOut" | "notFound" | "unavailable";

const faultOf = (status: number) => (status === 401 ? "signedOut" : status === 404 ? "notFound" : "unavailable");

export async function readSimilarity(documentId: string, options?: ApiOptions): Promise<SimilarityRead> {
  try {
    const answer = await createApi(options)("work.similarity.get", { params: { documentId }, query: undefined, body: undefined });
    return answer.ok ? { kind: "ready", value: answer.body } : { kind: faultOf(answer.status) };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function startSimilarity(documentId: string, options?: ApiOptions): Promise<SimilarityStart> {
  try {
    const answer = await createApi(options)("work.similarity.post", { params: { documentId }, query: undefined, body: undefined });
    return answer.ok ? "started" : answer.status === 429 ? "wait" : faultOf(answer.status);
  } catch {
    return "unavailable";
  }
}

/** How the teacher of the course asks the share to be counted for one assignment; null when nothing was set. */
export type AssignmentSimilarity = MigrationOperations["teacher.assignment-similarity.get"]["success"]["body"];
export type AssignmentSettings = NonNullable<AssignmentSimilarity["settings"]>;
export type AssignmentSettingsInput = MigrationOperations["teacher.assignment-similarity.put"]["body"];
export type AssignmentSimilarityRead =
  | { readonly kind: "ready"; readonly value: AssignmentSimilarity }
  | { readonly kind: "signedOut" | "notFound" | "unavailable" };

export async function readAssignmentSimilarity(assignmentId: string, options?: ApiOptions): Promise<AssignmentSimilarityRead> {
  try {
    const answer = await createApi(options)("teacher.assignment-similarity.get", { params: { assignmentId }, query: undefined, body: undefined });
    return answer.ok ? { kind: "ready", value: answer.body } : { kind: faultOf(answer.status) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** A call that gives no answer may have been written, so it is "unconfirmed". */
export async function saveAssignmentSimilarity(assignmentId: string, body: AssignmentSettingsInput, options?: ApiOptions): Promise<AssignmentSimilarityRead | { readonly kind: "unconfirmed" }> {
  try {
    const answer = await createApi(options)("teacher.assignment-similarity.put", { params: { assignmentId }, query: undefined, body });
    return answer.ok ? { kind: "ready", value: answer.body } : { kind: faultOf(answer.status) };
  } catch {
    return { kind: "unconfirmed" };
  }
}

/** Leaves a source out of the share. The answer is given as it is: what may be said after a write is decided by the page. */
export const excludeSimilaritySource = (documentId: string, sourceId: string, reason: SimilarityExclusionReason, text: string, options?: ApiOptions) =>
  createApi(options)("work.similarity-exclusions.post", { params: { documentId }, query: undefined, body: { sourceId, reason, text } });

export const restoreSimilaritySource = (documentId: string, exclusionId: string, text: string, options?: ApiOptions) =>
  createApi(options)("work.similarity-exclusion-restore.post", { params: { documentId, exclusionId }, query: undefined, body: { text } });

/** The kept copy of a source, opened at the passage marked red. The server answers it with a sandbox of its own. */
export function similarityCopyHref(documentId: string, sourceId: string, copy: NonNullable<SimilarityMatch["copy"]>): string {
  const at = copy.fragment === "" ? "" : `#${copy.fragment.replace(/[^\w=&.,%:~-]/gu, encodeURIComponent)}`;
  return `${SERVER_PREFIX}works/${encodeURIComponent(documentId)}/similarity/sources/${encodeURIComponent(sourceId)}?part=${copy.part}${at}`;
}

/** The public address of a source as a link, only http(s). */
export function sourceAddress(url: string | null): string | null {
  if (url === null) return null;
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}
