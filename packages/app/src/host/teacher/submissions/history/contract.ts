import { receiptWork } from "../../../shared/rounds/receipt";
// The teacher's history of submissions and withdrawals, and the switch in the assignment settings
// (WEB-1903; plan P-D3). WEB-2003: the switch uses the server's operations
// teacher.submission-withdrawal.get and .post (contract excerpt). LOK-WEB-21: the history read is
// teacher.submission-history.get for one student, checked against the contract's own answer schema;
// a rejected call reads as "unavailable", never "no history". The switch changes only on the
// server's answer (B-6). ARH-S8c: while the students' names are hidden the first history answers 503;
// only then teacher.submission-history-third.get is asked, so an older server gives what it gave before.
import migrationContracts from "../../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../../src/client/schema-check";
import type { ApiCall } from "../../../shared/api-call";

export type HistoryCall = ApiCall<
  "teacher.submission-history.get" | "teacher.submission-history-third.get" | "teacher.submission-withdrawal.get" | "teacher.submission-withdrawal.post"
  | "teacher.late-submissions.get"
  | "teacher.submission-contents.get" | "teacher.submission-reflections.get"
>;

/** One entry of the server's history; receipts stay with the server's evidence, not on screen. */
export type HistoryEvent = {
  readonly kind: "submission" | "withdrawal";
  readonly documentId?: string;
  readonly id: string;
  readonly attempt: number;
  readonly submissionId: string;
  readonly revision: number;
  /** Record time, `YYYY-MM-DDTHH:MM:SS.sssZ`. */
  readonly at: string;
  /** Present on a submission only. */
  readonly afterDeadline?: boolean;
};

/** ARH-S8c: an entry of a work whose student's name is not shown: no time and no receipt; the label of a submission is not needed here. */
export type WithheldEvent = Pick<HistoryEvent, "kind" | "attempt" | "revision">;

export type HistoryRead =
  | { readonly kind: "ready"; readonly events: readonly HistoryEvent[] }
  /** Oldest first, as the server lists them; there is no time to sort by. */
  | { readonly kind: "zadrzano"; readonly events: readonly WithheldEvent[] }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" }
  | { readonly kind: "nepoznato" };

export type SettingRead =
  | { readonly kind: "ready"; readonly enabled: boolean }
  | { readonly kind: "session-expired" }
  | { readonly kind: "nepoznato" };

export type SettingOutcome =
  | { readonly kind: "spremljeno"; readonly enabled: boolean }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "forbidden" }
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;
const UUID: Schema = { type: "string", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" };
const closed = (properties: Record<string, Schema>): Schema =>
  ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const HISTORY = migrationContracts["teacher.submission-history.get"].responses["200"].content["application/json"].schema as Schema;
const HISTORY_THIRD = migrationContracts["teacher.submission-history-third.get"].responses["200"].content["application/json"].schema as Schema;
const SETTING: Schema = closed({ allowed: { type: "boolean" }, changedAt: { anyOf: [{ type: "string", format: "date-time" }, { type: "null" }] } });

export async function readSubmissionHistory(call: HistoryCall, assignmentId: string, studentId: string): Promise<HistoryRead> {
  if (!matchesSchema(UUID, assignmentId) || !matchesSchema(UUID, studentId)) return { kind: "greska", code: "not_found" };
  try {
    const result = await call("teacher.submission-history.get", { params: { assignmentId, studentId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 503) return await readThirdHistory(call, assignmentId, studentId);
      return result.status === 404 ? { kind: "greska", code: "not_found" } : UNKNOWN;
    }
    if (result.status !== 200 || !matchesSchema(HISTORY, result.body)) return UNKNOWN;
    return readyHistory((result.body as { events: RawEvent[] }).events, assignmentId);
  } catch {
    return UNKNOWN;
  }
}

/** Asked only after the first route's 503; a refusal here (404 of an older server included) stays that 503. */
async function readThirdHistory(call: HistoryCall, assignmentId: string, studentId: string): Promise<HistoryRead> {
  const result = await call("teacher.submission-history-third.get", { params: { assignmentId, studentId }, query: undefined, body: undefined });
  if (!result.ok) return result.status === 401 ? { kind: "session-expired" } : UNKNOWN;
  if (result.status !== 200 || !matchesSchema(HISTORY_THIRD, result.body)) return UNKNOWN;
  const body = result.body as { withheld: true; events: WithheldEvent[] } | { withheld: false; events: RawEvent[] };
  if (!body.withheld) return readyHistory(body.events, assignmentId);
  return { kind: "zadrzano", events: body.events.map(({ kind, attempt, revision }) => ({ kind, attempt, revision })) };
}

type RawEvent = HistoryEvent & { receipt: unknown };

function readyHistory(raw: readonly RawEvent[], assignmentId: string): HistoryRead {
  const events = raw.map((event) => ({ ...toEvent(event), ...receiptWork(event, assignmentId) }));
  return new Set(events.map((e) => e.id)).size === events.length ? { kind: "ready", events } : UNKNOWN;
}

function toEvent({ kind, id, attempt, submissionId, revision, at, afterDeadline }: HistoryEvent): HistoryEvent {
  const base = { kind, id, attempt, submissionId, revision, at };
  return kind === "submission" ? { ...base, afterDeadline } : base;
}

export async function readWithdrawalSetting(call: HistoryCall, assignmentId: string): Promise<SettingRead> {
  if (!matchesSchema(UUID, assignmentId)) return UNKNOWN;
  try {
    const result = await call("teacher.submission-withdrawal.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) return result.status === 401 ? { kind: "session-expired" } : UNKNOWN;
    return result.status === 200 && matchesSchema(SETTING, result.body)
      ? { kind: "ready", enabled: (result.body as { allowed: boolean }).allowed }
      : UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}

/** The answer must name the value that was asked for; anything else is not shown as saved. */
export async function saveWithdrawalSetting(call: HistoryCall, assignmentId: string, enabled: boolean): Promise<SettingOutcome> {
  if (!matchesSchema(UUID, assignmentId)) return { kind: "greska", code: "not_found" };
  try {
    const result = await call("teacher.submission-withdrawal.post", { params: { assignmentId }, query: undefined, body: { allowed: enabled } });
    if (result.ok) {
      if (result.status !== 200 || !matchesSchema(SETTING, result.body)) return UNKNOWN;
      return (result.body as { allowed: boolean }).allowed === enabled ? { kind: "spremljeno", enabled } : UNKNOWN;
    }
    if (result.status === 401) return { kind: "session-expired" };
    if (result.status === 403) return { kind: "greska", code: "forbidden" };
    if (result.status === 404) return { kind: "greska", code: "not_found" };
    return UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}
