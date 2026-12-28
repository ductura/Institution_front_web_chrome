import type { ApiResult, createApi } from "./api";

type Api = ReturnType<typeof createApi>;
export type WorkVersionsAnswer = ApiResult<"work.versions-second.get">;

/**
 * The one place that asks for the versions of a work. While names are hidden the first route answers 503 and
 * the second one gives the same list without the submission times (`savedMinute: null`). The first route is
 * asked first, so students, works without hidden names and older servers get exactly the answer they always
 * had; a refusal of the second route is the refusal of the list.
 */
export async function askWorkVersions(documentId: string, api: Api, beforeRevision?: number): Promise<WorkVersionsAnswer> {
  const query = beforeRevision === undefined ? {} : { beforeRevision: String(beforeRevision) };
  const input = { params: { documentId }, query, body: undefined };
  const first = await api("work.versions.get", input);
  return first.ok || first.status !== 503 ? first : api("work.versions-second.get", input);
}
