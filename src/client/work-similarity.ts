// PODUDARNOST (D-260): the similarity check of a work. The check belongs to the server; here it is only read and
// started. "off" is an answer, not a failure: the server has no such check, and the page then does not exist.
import { createApi, SERVER_PREFIX, type ApiOptions } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";

export type SimilarityState = MigrationOperations["work.similarity.get"]["success"]["body"];
export type SimilarityReport = Extract<SimilarityState, { state: "done" }>["report"];
export type SimilarityMatch = SimilarityReport["matches"][number];
export type SimilaritySource = SimilarityReport["sources"][number];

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
