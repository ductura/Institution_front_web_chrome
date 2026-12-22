/**
 * The teacher's inbox of students' requests for a longer deadline or a late submission (NF-S-PRODULJ-NAST-WEB).
 *
 * ARH-E1: both kinds are read from teacher.extension-requests-second.get (oldest first) and decided through
 * teacher.extension-request-decision.post, which is always told the kind the teacher saw. A decision approves (with a
 * reason from the closed list) or declines one, with an optional response the student reads. An approval makes the
 * extension or the exception at proposedAt in the same server transaction, so a decision is "odluceno" only when the
 * answer names this request, of this kind, in the state asked for (B-6). The request carries no student name; the
 * page joins it to the roster it already reads.
 */

import type { createApi } from "./api";
import type { Read } from "./submission";

type Api = ReturnType<typeof createApi>;

export type DeadlineRequestKind = "extension" | "late_exception";
export type DeadlineRequestState = "pending" | "approved" | "declined" | "withdrawn";
/** The reasons an approval may name (the same closed list as a hand-made extension, without "all"). */
export const APPROVAL_REASONS = ["justified", "technical", "agreement"] as const;
export type ApprovalReason = (typeof APPROVAL_REASONS)[number];

export type DeadlineRequest = {
  readonly id: string;
  readonly studentId: string;
  readonly kind: DeadlineRequestKind;
  readonly proposedAt: string;
  /** The student's note (the contract's `note`). */
  readonly reason: string;
  /** The reason from the closed list the student named (N-13); null when none. */
  readonly reasonId: ApprovalReason | null;
  readonly state: DeadlineRequestState;
  readonly response: string | null;
  readonly decidedBy: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  /** The extension or exception an approval made. */
  readonly recordId: string | null;
};

export type DecisionDraft =
  | { readonly decision: "approve"; readonly reasonId: string; readonly response: string }
  | { readonly decision: "decline"; readonly response: string };

export type DecisionOutcome =
  | { readonly kind: "odluceno"; readonly request: DeadlineRequest }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" | "already_decided" }
  /** 408, 503, a broken connection, any other shape: the decision may be recorded. */
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;

type Listed = Read<{ kind: "ready"; requests: readonly DeadlineRequest[] }>;

type ContractItem = Omit<DeadlineRequest, "reason" | "recordId"> & {
  readonly note: string; readonly extensionId: string | null; readonly exceptionId: string | null;
};

/** An item of the contract in the shape the page knows. */
function fromContract(r: ContractItem): DeadlineRequest {
  return {
    id: r.id, studentId: r.studentId, kind: r.kind, proposedAt: r.proposedAt, reason: r.note, reasonId: r.reasonId,
    state: r.state, response: r.response, decidedBy: r.decidedBy, createdAt: r.createdAt, decidedAt: r.decidedAt,
    recordId: r.kind === "extension" ? r.extensionId : r.exceptionId,
  };
}

/** teacher.extension-requests-second.get: both kinds of an assignment; a failed read is never a partial or empty list. */
export async function readDeadlineRequests(client: Api, assignmentId: string): Promise<Listed> {
  try {
    const result = await client("teacher.extension-requests-second.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      return UNKNOWN;
    }
    const ids = result.body.requests.map((r) => r.id);
    if (new Set(ids).size !== ids.length) return UNKNOWN;
    return { kind: "ready", requests: result.body.requests.map(fromContract) };
  } catch {
    return UNKNOWN;
  }
}

/** The body sent, or null when it cannot be sent as typed. An empty response is left out (optional). */
export function decisionBody(draft: DecisionDraft):
  | { decision: "approve"; reasonId: ApprovalReason; response?: string }
  | { decision: "decline"; response?: string }
  | null {
  const response = draft.response.trim();
  if (response.length > 500 || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(response)) return null;
  const optional = response === "" ? {} : { response };
  if (draft.decision === "decline") return { decision: "decline", ...optional };
  if (!(APPROVAL_REASONS as readonly string[]).includes(draft.reasonId)) return null;
  return { decision: "approve", reasonId: draft.reasonId as ApprovalReason, ...optional };
}

/**
 * teacher.extension-request-decision.post, with the kind of the request. A success only when the answer is this
 * request, of this kind, in the state asked for (B-6).
 */
export async function decideDeadlineRequest(
  client: Api, assignmentId: string, target: Pick<DeadlineRequest, "id" | "kind">, draft: DecisionDraft,
): Promise<DecisionOutcome> {
  const body = decisionBody(draft);
  if (body === null) return { kind: "greska", code: "invalid" };
  const requestId = target.id;
  try {
    const result = await client("teacher.extension-request-decision.post", {
      params: { assignmentId, requestId }, query: undefined, body: { ...body, kind: target.kind },
    });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      if (result.status === 409) return { kind: "greska", code: "already_decided" };
      if (result.code === "client_rejected" || result.status === 400 || result.status === 413 || result.status === 415 || result.status === 422) {
        return { kind: "greska", code: "invalid" };
      }
      return UNKNOWN;
    }
    const { request } = result.body;
    const wanted = body.decision === "approve" ? "approved" : "declined";
    if (request.id !== requestId || request.kind !== target.kind || request.state !== wanted) return UNKNOWN;
    return { kind: "odluceno", request: fromContract({ ...request, kind: request.kind, exceptionId: request.exceptionId ?? null }) };
  } catch {
    return UNKNOWN;
  }
}
