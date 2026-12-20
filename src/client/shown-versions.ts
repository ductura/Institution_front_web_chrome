import { browserTransport, createApi, type ApiOptions } from "./api";
import { readTimeMachineVersions, type VersionsResult } from "./time-machine";

export type ShownVersions = VersionsResult & { confirmedRevision?: number | null };

// Only the teacher's first page requests this confirmation. Keep ordinary history
// reads and the public live channel unchanged. A missing header identifies legacy
// servers. An explicit unknown must never fall back to guessing from the list.
export async function readShownVersions(
  documentId: string, hash: string, submitted: boolean, options: ApiOptions = {},
): Promise<ShownVersions> {
  if (!/^[a-f0-9]{64}$/.test(hash)) return { kind: "unavailable" };
  let binding: string | null = null;
  const fetchImpl: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("ductus-shown-state", (submitted ? "submitted:" : "live:") + hash);
    const response = await (options.fetchImpl ?? browserTransport)(input, { ...init, headers });
    binding = response.headers.get("ductus-shown-revision");
    return response;
  };
  const page = await readTimeMachineVersions(documentId, createApi({ ...options, fetchImpl }));
  if (page.kind !== "ready" || binding === null) return page;
  const first = page.versions[0];
  const matches = first && first.kind === (submitted ? "submission" : "checkpoint") &&
    Number.isSafeInteger(first.revision) && first.revision > 0 && String(first.revision) === binding;
  return { ...page, confirmedRevision: matches ? first.revision : null };
}
