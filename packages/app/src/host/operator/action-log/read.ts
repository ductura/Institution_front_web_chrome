import { createApi, type ApiOptions, type ApiResult } from "@/client/api";
import { filterRows, NO_FILTER, rowsOf, type ActionFilter } from "./view";

const OPERATION = "institution.admin-actions.get";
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
  /** The number of newest entries the answer is cut to, or null when nothing is left out. */
  readonly cutTo: number | null;
};
/** "gone": the page asked for is past the last one. */
export type ActionLogRead = { kind: "ready"; data: ActionLogData } | { kind: "denied" | "unavailable" | "gone" };

/**
 * One page of the log, newest first; 401/403 is "denied", anything else that is no answer "unavailable".
 * ARH-S9d: the page works against this paged shape. Until the contract here has the server's paged route, the filter and
 * the pages are taken from the whole list of institution.admin-actions.get; then only this function changes.
 */
export async function readActionLog({ filter, page }: ActionLogQuery = { filter: NO_FILTER, page: 1 }, options?: ApiOptions): Promise<ActionLogRead> {
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query: {}, body: undefined });
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
    if (!answer.ok) return { kind: "unavailable" };
    const all: readonly ActionLogEntry[] = answer.body.entries;
    const matching = filterRows(rowsOf(all), filter).map((row) => row.entry);
    const start = (page - 1) * SERVER_PAGE_SIZE;
    if (page > 1 && start >= matching.length) return { kind: "gone" };
    return { kind: "ready", data: {
      entries: matching.slice(start, start + SERVER_PAGE_SIZE), total: matching.length, cutTo: answer.body.truncated ? all.length : null,
    } };
  } catch {
    return { kind: "unavailable" };
  }
}
