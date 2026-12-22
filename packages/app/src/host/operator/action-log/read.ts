import { createApi, type ApiOptions, type ApiResult, type Input } from "@/client/api";
import { askedName, NO_FILTER, type ActionFilter } from "./view";

const OPERATION = "institution.admin-actions-second.page.get";
type Query = Input<typeof OPERATION>["query"];
type Answer = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];
/** ARH-S9d: the server may record a kind of action the contract here does not know yet, so `action` is any code. */
export type ActionLogEntry = Omit<Answer["entries"][number], "action"> & { action: string };

/** Entries in one page of the server's answer. */
export const SERVER_PAGE_SIZE = 50;
export type ActionLogQuery = { readonly filter: ActionFilter; readonly page: number };
export type ActionLogData = {
  readonly entries: readonly ActionLogEntry[];
  /** How many entries match the filter in all, not only on this page. */
  readonly total: number;
};
/** "gone": the page asked for is past the last one. */
export type ActionLogRead = { kind: "ready"; data: ActionLogData } | { kind: "denied" | "unavailable" | "gone" };

/** The filters that are set, in the server's words; an empty query is the whole log. */
function queryOf({ filter, page }: ActionLogQuery): Query {
  const name = askedName(filter.name);
  return {
    ...(filter.what !== "" && { action: filter.what }),
    ...(filter.role !== "" && { actorRole: filter.role }),
    ...(name !== "" && { actorName: name }),
    ...(page > 1 && { page: String(page) }),
  } as Query;
}

/**
 * One page of the log, newest first; 401/403 is "denied", anything else that is no answer "unavailable".
 * ARH-S9d: the server filters and pages the whole log, so `total` and the pages are always of the filtered log.
 */
export async function readActionLog(asked: ActionLogQuery = { filter: NO_FILTER, page: 1 }, options?: ApiOptions): Promise<ActionLogRead> {
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query: queryOf(asked), body: undefined });
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
    if (answer.status === 404) return { kind: "gone" };
    if (!answer.ok) return { kind: "unavailable" };
    return { kind: "ready", data: { entries: answer.body.entries, total: answer.body.total } };
  } catch {
    return { kind: "unavailable" };
  }
}
