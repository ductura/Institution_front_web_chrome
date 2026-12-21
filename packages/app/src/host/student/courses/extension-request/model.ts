// Pure rules of the student's request form (NF-S-PRODULJ-WEB): the draft's date and what each state says.
// No network and no React here; the sending is src/client/student-deadline-requests.ts through the port.
import type { RequestDraft, StudentDeadlineRequest, StudentRequestKind } from "../../../../../../../src/client/student-deadline-requests";
import { EXTENSION_REASONS, REASON_MAX } from "../../../../../../../src/client/student-deadline-requests";
import { zagrebInstant } from "../../../../../../../src/lib/i18n/zagreb";
import { protoDateTime } from "../../home/format";
import { requestText as t } from "./messages.hr";

export type Problem = "needDue" | "needReasonId" | "dueNotLater" | "dueNotFuture" | "needReason" | "reasonTooLong" | "reasonBad";

/** The instant of a typed date and time ("2026-12-27T23:59") on the Zagreb clock, wherever the device is; null when it is not one. */
export const instantOf = (local: string): string | null => zagrebInstant(local);

/**
 * The draft to send, or the first problem. An extension must lie after the deadline in force, a late submission
 * (asked after the deadline) in the future and after that deadline too. Both name a reason from the closed list (N-13).
 * The server decides the rest. The request key is the panel's: the same one for the same data sent again.
 */
export function draftFrom(
  input: {
    readonly kind: StudentRequestKind; readonly due: string; readonly reason: string; readonly dueAt: string | null; readonly now: number;
    /** The reason from the closed list (N-13), for both kinds. */
    readonly reasonId: string;
  },
): { readonly draft: Omit<RequestDraft, "requestKey"> } | { readonly problem: Problem } {
  const reason = input.reason.trim();
  if (input.due.trim() === "") return { problem: "needDue" };
  const proposedAt = instantOf(input.due);
  if (proposedAt === null) return { problem: "needDue" };
  const at = Date.parse(proposedAt);
  const due = input.dueAt === null ? Number.NaN : Date.parse(input.dueAt);
  if (Number.isFinite(due) && at <= due) return { problem: "dueNotLater" };
  if (at <= input.now) return { problem: "dueNotFuture" };
  if (!(EXTENSION_REASONS as readonly string[]).includes(input.reasonId)) return { problem: "needReasonId" };
  if (reason === "") return { problem: "needReason" };
  if (reason.length > REASON_MAX) return { problem: "reasonTooLong" };
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(reason)) return { problem: "reasonBad" };
  return { draft: { kind: input.kind, proposedAt, reason, reasonId: input.reasonId } };
}

export const problemText = (p: Problem): string => t[p];

/** The sentence about a request that waits. */
export function pendingLine(request: Pick<StudentDeadlineRequest, "kind" | "proposedAt">): string {
  const when = protoDateTime(request.proposedAt);
  return (request.kind === "late_exception" ? t.pendingLate : t.pendingProposed).replace("{when}", when);
}

/** An approval whose granted deadline has passed: it is history, not a deadline in force. */
export function approvalPassed(request: Pick<StudentDeadlineRequest, "state" | "proposedAt">, now: number): boolean {
  return request.state === "approved" && Date.parse(request.proposedAt) < now;
}

/** The sentence about an approval: the new deadline, as the teacher granted it, in the past tense once it has passed. */
export function approvedLine(request: Pick<StudentDeadlineRequest, "kind" | "proposedAt">, passed: boolean): string {
  const late = request.kind === "late_exception";
  return (passed ? (late ? t.approvedLatePassed : t.approvedPassed) : late ? t.approvedLateUntil : t.approvedUntil).replace("{when}", protoDateTime(request.proposedAt));
}
