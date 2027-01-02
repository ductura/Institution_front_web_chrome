import { shownVersionsApi, type ApiOptions } from "./api";
import { readTimeMachineVersions, type VersionsResult } from "./time-machine";

export type CommentState = { readonly documentId: string; readonly revision: number; readonly hash: string; readonly submitted: boolean; readonly shared?: true };
export type ShownVersions = VersionsResult & { confirmedRevision?: number | null; commentState?: CommentState };

// Only the teacher's first page requests this confirmation. Keep ordinary history
// reads and the public live channel unchanged. A missing header identifies legacy
// servers. An explicit unknown must never fall back to guessing from the list.
export async function readShownVersions(
  documentId: string, hash: string, submitted: boolean, options: ApiOptions = {},
): Promise<ShownVersions> {
  if (!/^[a-f0-9]{64}$/.test(hash)) return { kind: "unavailable" };
  let binding: string | null = null;
  let capability: string | null = null;
  const api = shownVersionsApi(hash, submitted, (value, advertised) => {
    binding = value;
    capability = advertised;
  }, options);
  const page = await readTimeMachineVersions(documentId, api);
  if (page.kind !== "ready" || (binding === null && capability === null)) return page;
  const first = page.versions[0];
  const matches = first && first.kind === (submitted ? "submission" : "checkpoint") &&
    Number.isSafeInteger(first.revision) && first.revision > 0 && String(first.revision) === binding;
  if (!matches || (capability !== null && capability !== "1")) return { ...page, confirmedRevision: null };
  return { ...page, confirmedRevision: first.revision, ...(capability === "1"
    ? { commentState: { documentId, revision: first.revision, hash, submitted } } : {}) };
}
