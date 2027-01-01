import type { SubmissionReceipt } from "@/client/submission";
import type { ApiCall } from "../../../shared/api-call";
import { receiptWork } from "../../../shared/rounds/receipt";
// NF-3 PR-13, PR-15 (E-11b, E-11c; PO-38, PO-39): the student's own history of submissions and
// withdrawals, student.submission-history.get from the contract excerpt, checked against the
// contract's answer schema. A rejected call reads as "unavailable", never as "no history".
import migrationContracts from "../../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../../src/client/schema-check";
import type { SignedWithdrawalReceipt } from "../withdraw/contract";

export type HistoryCall = ApiCall<"student.submission-history.get">;

/** One entry of the history; a submission's receipt stays with the server, a withdrawal's can be saved. */
export type HistoryEvent =
  | { readonly kind: "submission"; readonly documentId?: string; readonly id: string; readonly attempt: number; readonly submissionId: string; readonly revision: number; readonly at: string; readonly afterDeadline: boolean;
      /** A submission of the team's shared document: the server time of the reader's own confirmation. Absent when the server names none. */
      readonly teamConfirmedAt?: string }
  | { readonly kind: "withdrawal"; readonly id: string; readonly attempt: number; readonly submissionId: string; readonly revision: number; readonly at: string; readonly receipt: SignedWithdrawalReceipt | null };

export type StudentHistory = {
  /** False: the teacher or the faculty does not allow withdrawing for this assignment (PO-38). */
  readonly withdrawalAllowed: boolean;
  readonly dueAt: string;
  readonly events: readonly HistoryEvent[];
};

export type HistoryRead =
  | { readonly kind: "ready"; readonly history: StudentHistory }
  | { readonly kind: "session-expired" }
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HISTORY = migrationContracts["student.submission-history.get"].responses["200"].content["application/json"].schema as Schema;

type Raw = { kind: string; id: string; attempt: number; submissionId: string; revision: number; at: string; afterDeadline?: boolean; teamConfirmedAt?: string | null; receipt?: unknown };

function toEvent(raw: Raw): HistoryEvent {
  const { id, attempt, submissionId, revision, at } = raw;
  return raw.kind === "submission"
    ? { kind: "submission", id, attempt, submissionId, revision, at, afterDeadline: raw.afterDeadline === true,
        ...(raw.teamConfirmedAt ? { teamConfirmedAt: raw.teamConfirmedAt } : {}) }
    : { kind: "withdrawal", id, attempt, submissionId, revision, at, receipt: (raw.receipt ?? null) as SignedWithdrawalReceipt | null };
}

async function checked(call: HistoryCall, assignmentId: string) {
  if (!UUID.test(assignmentId)) return UNKNOWN;
  try {
    const result = await call("student.submission-history.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) return result.status === 401 ? { kind: "session-expired" as const } : UNKNOWN;
    if (result.status !== 200 || !matchesSchema(HISTORY, result.body)) return UNKNOWN;
    const body = result.body as { withdrawalAllowed: boolean; dueAt: string; events: Raw[] };
    const events = body.events.map(raw => ({ ...toEvent(raw), ...receiptWork(raw, assignmentId) }));
    if (new Set(events.map((e) => e.id)).size !== events.length) return UNKNOWN;
    return { kind: "ready" as const, raw: body.events, history: { withdrawalAllowed: body.withdrawalAllowed, dueAt: body.dueAt, events } };
  } catch {
    return UNKNOWN;
  }
}

export async function readStudentHistory(call: HistoryCall, assignmentId: string): Promise<HistoryRead> {
  const result = await checked(call, assignmentId);
  return result.kind === "ready" ? { kind: "ready", history: result.history } : result;
}

export type CopyFields = { attempt: number; revision: number; submissionId: string; artifactSha256: string };

// Never skip an unsigned attempt, bridge a withdrawal or infer the reason for a newer submission.
export function neighbours(history: StudentHistory) {
  const withdrawn = new Set(history.events.filter(e => e.kind === "withdrawal").map(e => e.submissionId));
  const rows = history.events.filter(e => e.kind === "submission").sort((a, b) => a.attempt - b.attempt);
  if (new Set(rows.map(e => e.attempt)).size !== rows.length || rows.some(e => e.id !== e.submissionId)) return [];
  return rows.flatMap((first, i) => {
    const next = rows[i + 1];
    return next && first.documentId && next.documentId === first.documentId &&
      first.attempt + 1 === next.attempt && first.revision <= next.revision &&
      Date.parse(first.at) <= Date.parse(next.at) && !withdrawn.has(first.id) && !withdrawn.has(next.id)
      ? [first.attempt] : [];
  });
}

/** Read the caller's history again on demand. No identity, signature or team membership leaves this scope. */
export async function readCopies(call: HistoryCall, assignmentId: string, expected: StudentHistory,
  attempt: number): Promise<readonly CopyFields[] | null> {
  const result = await checked(call, assignmentId);
  if (result.kind !== "ready" || !matchesSchema({ const: expected }, result.history) ||
      !neighbours(result.history).includes(attempt)) return null;
  const rows = result.raw.filter(e => e.kind === "submission" && (e.attempt === attempt || e.attempt === attempt + 1))
    .sort((a, b) => a.attempt - b.attempt);
  function bound(row: Raw | undefined) {
    const p = (row?.receipt as SubmissionReceipt | null)?.payload;
    return row && p && p.assignmentId === assignmentId && p.submissionId === row.submissionId &&
      p.revision === row.revision && Date.parse(p.requestedAt) === Date.parse(row.at) &&
      p.afterDeadline === row.afterDeadline ? p : null;
  }
  const first = bound(rows[0]);
  const next = bound(rows[1]);
  if (!first || !next || first.evidenceDomainId !== next.evidenceDomainId ||
      first.evidencePackageId !== next.evidencePackageId || first.principalId !== next.principalId ||
      (first.revision === next.revision && first.artifactSha256 !== next.artifactSha256)) return null;
  return [first, next].map(({ submissionId, artifactSha256, revision }, index) =>
    ({ submissionId, artifactSha256, revision, attempt: attempt + index }));
}
