// Pure rules of the student's request form (NF-S-PRODULJ-WEB): the draft's date and what each state says.
// No network and no React here; the sending is src/client/student-deadline-requests.ts through the port.
import type { RequestDraft, StudentDeadlineRequest, StudentRequestKind } from "../../../../../../../src/client/student-deadline-requests";
import { REASON_MAX } from "../../../../../../../src/client/student-deadline-requests";
import { protoDateTime } from "../../home/format";
import { requestText as t } from "./messages.hr";

export type Problem = "needDue" | "dueNotLater" | "dueNotFuture" | "needReason" | "reasonTooLong" | "reasonBad";

/** The ISO instant of a typed local date and time ("2026-12-27T23:59"), or null when it is not one. */
export function instantOf(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const at = new Date(local);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/**
 * The draft to send, or the first problem. An extension must lie after the deadline in force, a late submission
 * (asked after the deadline) must lie in the future; the server decides the rest.
 */
export function draftFrom(
  input: { readonly kind: StudentRequestKind; readonly due: string; readonly reason: string; readonly dueAt: string | null; readonly now: number },
): { readonly draft: RequestDraft } | { readonly problem: Problem } {
  const reason = input.reason.trim();
  if (input.due.trim() === "") return { problem: "needDue" };
  const proposedAt = instantOf(input.due);
  if (proposedAt === null) return { problem: "needDue" };
  const at = Date.parse(proposedAt);
  const due = input.dueAt === null ? Number.NaN : Date.parse(input.dueAt);
  if (input.kind === "extension" && Number.isFinite(due) && at <= due) return { problem: "dueNotLater" };
  if (at <= input.now) return { problem: "dueNotFuture" };
  if (reason === "") return { problem: "needReason" };
  if (reason.length > REASON_MAX) return { problem: "reasonTooLong" };
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(reason)) return { problem: "reasonBad" };
  return { draft: { kind: input.kind, proposedAt, reason } };
}

export const problemText = (p: Problem): string => t[p];

/** The sentence about a request that waits. */
export function pendingLine(request: Pick<StudentDeadlineRequest, "kind" | "proposedAt">): string {
  const when = protoDateTime(request.proposedAt);
  return (request.kind === "late_exception" ? t.pendingLate : t.pendingProposed).replace("{when}", when);
}

/** The sentence about an approval: the new deadline, as the teacher granted it. */
export function approvedLine(request: Pick<StudentDeadlineRequest, "kind" | "proposedAt">): string {
  return (request.kind === "late_exception" ? t.approvedLateUntil : t.approvedUntil).replace("{when}", protoDateTime(request.proposedAt));
}
