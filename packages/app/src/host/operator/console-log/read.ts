import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const OPERATION = "ops.action-log.get";
export type ConsoleLogData = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];
export type ConsoleLogEntry = ConsoleLogData["entries"][number];
export type ConsoleLogPage = { entries: readonly ConsoleLogEntry[]; next: ConsoleLogData["next"] };

type ConsoleLogRead = { kind: "ready"; data: ConsoleLogPage } | { kind: "denied" | "unavailable" };
export type ConsoleLogState = ConsoleLogRead | { kind: "loading" };

/** The contract wants ISO instants with a trailing Z; the server filters by period, the page by person, kind and subject. */
export type Period = { from: Date; to: Date };

/**
 * KONZ-PRIKAZ-WEB: one page of ops.action-log.get for `period`, or the page after `after` (the cursor of the
 * previous page). 401/403 is "denied" and shows no entry; anything else, a malformed answer included, is "unavailable".
 */
export async function readConsoleLog(options: ApiOptions & { period: Period; after?: number | string | null }): Promise<ConsoleLogRead> {
  const query = {
    from: options.period.from.toISOString(),
    to: options.period.to.toISOString(),
    ...(options.after === undefined || options.after === null ? {} : { after: String(options.after) }),
  };
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query, body: undefined });
    if (answer.ok) return { kind: "ready", data: { entries: answer.body.entries, next: answer.body.next } };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
