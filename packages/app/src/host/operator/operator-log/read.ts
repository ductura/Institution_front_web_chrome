import { createApi, type ApiOptions, type ApiResult } from "@/client/api";
import { zagrebInstant, zagrebLocalMinute } from "@/lib/i18n/zagreb";

const OPERATION = "ops.action-log.get";
export type OperatorLogData = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];
export type OperatorLogEntry = OperatorLogData["entries"][number];
export type OperatorLogPage = { entries: readonly OperatorLogEntry[]; next: number | null };

type OperatorLogRead = { kind: "ready"; data: OperatorLogPage } | { kind: "denied" | "unavailable" | "invalid" };
export type OperatorLogState = OperatorLogRead | { kind: "loading" };

/** The period asked for: whole days on the clock of the institution, `from` inclusive and `to` inclusive. */
export type Period = { readonly from: string; readonly to: string };
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_DAYS = 7;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The calendar day `days` after `day`. Counted on the calendar, so a day of 23 or 25 hours moves nothing. */
const dayAfter = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The last `DEFAULT_DAYS` days up to and including today on the institution's clock (`now` is injected for tests). */
export function defaultPeriod(now: Date = new Date()): Period {
  const to = zagrebLocalMinute(now.toISOString()).slice(0, 10);
  return { from: dayAfter(to, 1 - DEFAULT_DAYS), to };
}

/** A calendar day (`YYYY-MM-DD`) that exists, as its number on the calendar (never an instant to send), else null. */
function dayNumber(day: string): number | null {
  if (!DAY.test(day)) return null;
  const at = Date.parse(`${day}T00:00:00.000Z`);
  return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day ? null : at;
}

/** Why a period cannot be sent, else null: a day that does not exist, `to` before `from`, or more than a year. */
export function periodProblem(period: Period): "missing" | "order" | "long" | null {
  const from = dayNumber(period.from);
  const to = dayNumber(period.to);
  if (from === null || to === null) return "missing";
  if (to < from) return "order";
  return to - from > 366 * DAY_MS ? "long" : null;
}

/** The two instants of the query: midnight at the institution that starts `from`, and the last millisecond before the midnight that ends `to`. */
export function queryOf(period: Period): { from: string; to: string } {
  const midnight = (day: string) => Date.parse(zagrebInstant(`${day}T00:00`) as string);
  return { from: new Date(midnight(period.from)).toISOString(), to: new Date(midnight(dayAfter(period.to, 1)) - 1).toISOString() };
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
