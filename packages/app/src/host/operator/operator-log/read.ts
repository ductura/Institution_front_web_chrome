import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const OPERATION = "ops.action-log.get";
export type OperatorLogData = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];
export type OperatorLogEntry = OperatorLogData["entries"][number];
export type OperatorLogPage = { entries: readonly OperatorLogEntry[]; next: number | null };

type OperatorLogRead = { kind: "ready"; data: OperatorLogPage } | { kind: "denied" | "unavailable" | "invalid" };
export type OperatorLogState = OperatorLogRead | { kind: "loading" };

/** The period asked for: whole days in the browser's calendar, `from` inclusive and `to` inclusive. */
export type Period = { readonly from: string; readonly to: string };
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_DAYS = 7;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The last `DEFAULT_DAYS` days up to and including today (UTC calendar days, `now` is injected for tests). */
export function defaultPeriod(now: Date = new Date()): Period {
  return { from: new Date(now.getTime() - (DEFAULT_DAYS - 1) * DAY_MS).toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
}

/** A calendar day (`YYYY-MM-DD`) that exists, else null. */
function dayStart(day: string): number | null {
  if (!DAY.test(day)) return null;
  const at = Date.parse(`${day}T00:00:00.000Z`);
  return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day ? null : at;
}

/** Why a period cannot be sent, else null: a day that does not exist, `to` before `from`, or more than a year. */
export function periodProblem(period: Period): "missing" | "order" | "long" | null {
  const from = dayStart(period.from);
  const to = dayStart(period.to);
  if (from === null || to === null) return "missing";
  if (to < from) return "order";
  return to - from > 366 * DAY_MS ? "long" : null;
}

/** The two instants of the query: the start of `from` and the last millisecond of `to`, both with the trailing Z. */
export function queryOf(period: Period): { from: string; to: string } {
  return { from: new Date(dayStart(period.from) as number).toISOString(), to: new Date((dayStart(period.to) as number) + DAY_MS - 1).toISOString() };
}

/**
 * NF-O-DNEVNIK-WEB: one page of ops.action-log.get for `period`, or the page after `after`. A period the contract
 * cannot take is "invalid" and nothing is sent; 401/403 is "denied" and shows no entry; anything else is "unavailable".
 */
export async function readOperatorLog(period: Period, options?: ApiOptions & { after?: number }): Promise<OperatorLogRead> {
  if (periodProblem(period) !== null) return { kind: "invalid" };
  const query = { ...queryOf(period), ...(options?.after === undefined ? {} : { after: String(options.after) }) };
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query, body: undefined });
    if (answer.ok) return { kind: "ready", data: { entries: answer.body.entries, next: answer.body.next } };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
