/**
 * The teacher's inbox of students' requests for a longer deadline or a late submission (NF-S-PRODULJ-NAST-WEB).
 *
 * ARH-E1: a request for a longer deadline is read from teacher.extension-requests.get and decided through
 * teacher.extension-request-decision.post, so the reason the student named (N-13, reasonId) reaches the page. The
 * extension contract has no late submission, so those alone are still read from teacher.deadline-requests.get
 * (filtered to late_exception) and decided through teacher.deadline-request-decision.post. The two lists are joined
 * oldest first. A decision approves (with a reason from the closed list) or declines one, with an
 * optional response the student reads. An approval makes the extension or the exception at proposedAt in the same
 * server transaction, so a decision is "odluceno" only when the answer names this request in the state asked for
 * (B-6). The request carries no student name; the page joins it to the roster it already reads.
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
  /** The student's note (on the extension contract: `note`). */
  readonly reason: string;
  /** The reason from the closed list the student named for an extension (N-13); null when none, absent for a late submission. */
  readonly reasonId?: ApprovalReason | null;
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

type ExtensionItem = {
  id: string; studentId: string; reasonId: ApprovalReason | null; note: string; proposedAt: string; state: DeadlineRequestState;
  response: string | null; decidedBy: string | null; createdAt: string; decidedAt: string | null; extensionId: string | null;
};

/** An item of the extension contract in the shape the page knows. */
function fromExtension(r: ExtensionItem): DeadlineRequest {
  return {
    id: r.id, studentId: r.studentId, kind: "extension", proposedAt: r.proposedAt, reason: r.note, reasonId: r.reasonId,
    state: r.state, response: r.response, decidedBy: r.decidedBy, createdAt: r.createdAt, decidedAt: r.decidedAt, recordId: r.extensionId,
  };
}

function failed(status: number): Listed {
  if (status === 401) return { kind: "session-expired" };
  if (status === 404) return { kind: "greska", code: "not_found" };
  return UNKNOWN;
}

/**
 * The requests of an assignment: extensions from teacher.extension-requests.get, late submissions from
 * teacher.deadline-requests.get. Either read failing fails the whole (never a partial or empty list); "invalid" is
 * no shape this page knows, so unknown.
 */
export async function readDeadlineRequests(client: Api, assignmentId: string): Promise<Listed> {
  try {
    const [ext, late] = await Promise.all([
      client("teacher.extension-requests.get", { params: { assignmentId }, query: undefined, body: undefined }),
      client("teacher.deadline-requests.get", { params: { assignmentId }, query: undefined, body: undefined }),
    ]);
    if (!ext.ok) return failed(ext.status);
    if (!late.ok) return failed(late.status);
    const requests = [
      ...ext.body.requests.map(fromExtension),
      ...late.body.requests.filter((r) => r.kind === "late_exception"),
    ].map((r, i) => ({ r, i })).sort((a, b) => a.r.createdAt.localeCompare(b.r.createdAt) || a.i - b.i).map(({ r }) => r);
    const ids = requests.map((r) => r.id);
    if (new Set(ids).size !== ids.length) return UNKNOWN;
    return { kind: "ready", requests };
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
 * The decision on one request: an extension through teacher.extension-request-decision.post, a late submission
 * through teacher.deadline-request-decision.post. A success only when the answer is this request in the state asked for (B-6).
 */
export async function decideDeadlineRequest(
  client: Api, assignmentId: string, target: Pick<DeadlineRequest, "id" | "kind">, draft: DecisionDraft,
): Promise<DecisionOutcome> {
  const body = decisionBody(draft);
  if (body === null) return { kind: "greska", code: "invalid" };
  const requestId = target.id;
  try {
    const result = target.kind === "extension"
      ? await client("teacher.extension-request-decision.post", { params: { assignmentId, requestId }, query: undefined, body })
          .then((r) => (r.ok ? { ...r, body: { request: fromExtension(r.body.request) } } : r))
      : await client("teacher.deadline-request-decision.post", { params: { assignmentId, requestId }, query: undefined, body });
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
    return { kind: "odluceno", request };
  } catch {
    return UNKNOWN;
  }
}
