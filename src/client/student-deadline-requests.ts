/**
 * The student's own requests for a longer deadline or a late submission (NF-S-PRODULJ-WEB).
 *
 * student.deadline-requests.get lists the student's requests of an assignment, student.deadline-request.post
 * files one, student.deadline-request.delete withdraws one that still waits. A filing or a withdrawal is
 * "poslano" / "povuceno" only when the answer names a request in the state asked for (B-6); anything else the
 * page does not understand is "nepoznato", never a success. A request carries no mark of suspicion or penalty
 * (PRODUCT section 5): only what the student wrote and what the teacher answered.
 */

import type { createApi } from "./api";
import type { Read } from "./submission";

type Api = ReturnType<typeof createApi>;

export type StudentRequestKind = "extension" | "late_exception";
export type StudentRequestState = "pending" | "approved" | "declined" | "withdrawn";

export type StudentDeadlineRequest = {
  readonly id: string;
  readonly kind: StudentRequestKind;
  readonly proposedAt: string;
  readonly reason: string;
  readonly state: StudentRequestState;
  readonly response: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
};

export type RequestDraft = { readonly kind: StudentRequestKind; readonly proposedAt: string; readonly reason: string };

export type FileOutcome =
  | { readonly kind: "poslano"; readonly request: StudentDeadlineRequest }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" | "already_open" }
  /** 408, 503, a broken connection, any other shape: the request may be recorded. */
  | { readonly kind: "nepoznato" };

export type WithdrawOutcome =
  | { readonly kind: "povuceno"; readonly request: StudentDeadlineRequest }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "already_decided" }
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const REASON_MAX = 500;

/** The body sent, or null when it cannot be sent as typed (empty or long reason, control characters, a bad date). */
export function requestBody(draft: RequestDraft): { kind: StudentRequestKind; proposedAt: string; reason: string } | null {
  const reason = draft.reason.trim();
  if (reason === "" || reason.length > REASON_MAX || CONTROL.test(reason)) return null;
  if (!ISO.test(draft.proposedAt) || Number.isNaN(Date.parse(draft.proposedAt))) return null;
  if (draft.kind !== "extension" && draft.kind !== "late_exception") return null;
  return { kind: draft.kind, proposedAt: draft.proposedAt, reason };
}

/** The request still waiting for the teacher's answer, if any (the server allows one at a time). */
export function pendingRequest(requests: readonly StudentDeadlineRequest[], kind?: StudentRequestKind): StudentDeadlineRequest | null {
  return requests.find((r) => r.state === "pending" && (kind === undefined || r.kind === kind)) ?? null;
}

/** The newest answered or withdrawn request of the kind, by when it was filed; null when there is none. */
export function latestRequest(requests: readonly StudentDeadlineRequest[], kind: StudentRequestKind): StudentDeadlineRequest | null {
  const of = requests.filter((r) => r.kind === kind);
  return of.reduce<StudentDeadlineRequest | null>((best, r) => (best === null || Date.parse(r.createdAt) > Date.parse(best.createdAt) ? r : best), null);
}

/** student.deadline-requests.get; a failed read is never an empty list. */
export async function readStudentRequests(
  client: Api, assignmentId: string,
): Promise<Read<{ kind: "ready"; requests: readonly StudentDeadlineRequest[] }>> {
  try {
    const result = await client("student.deadline-requests.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      return UNKNOWN;
    }
    const ids = result.body.requests.map((r) => r.id);
    if (new Set(ids).size !== ids.length) return UNKNOWN;
    return { kind: "ready", requests: result.body.requests };
  } catch {
    return UNKNOWN;
  }
}

/** student.deadline-request.post: a success only when the answer is a pending request of the kind and date sent (B-6). */
export async function fileDeadlineRequest(client: Api, assignmentId: string, draft: RequestDraft): Promise<FileOutcome> {
  const body = requestBody(draft);
  if (body === null) return { kind: "greska", code: "invalid" };
  try {
    const result = await client("student.deadline-request.post", { params: { assignmentId }, query: undefined, body });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      if (result.status === 409) return { kind: "greska", code: "already_open" };
      if (result.code === "client_rejected" || result.status === 400 || result.status === 413 || result.status === 415 || result.status === 422) {
        return { kind: "greska", code: "invalid" };
      }
      return UNKNOWN;
    }
    const { request } = result.body;
    if (request.state !== "pending" || request.kind !== body.kind || request.proposedAt !== body.proposedAt) return UNKNOWN;
    return { kind: "poslano", request };
  } catch {
    return UNKNOWN;
  }
}

/** student.deadline-request.delete: a success only when the answer is this request, withdrawn (B-6). */
export async function withdrawDeadlineRequest(client: Api, assignmentId: string, requestId: string): Promise<WithdrawOutcome> {
  try {
    const result = await client("student.deadline-request.delete", { params: { assignmentId, requestId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      if (result.status === 409) return { kind: "greska", code: "already_decided" };
      return UNKNOWN;
    }
    const { request } = result.body;
    if (request.id !== requestId || request.state !== "withdrawn") return UNKNOWN;
    return { kind: "povuceno", request };
  } catch {
    return UNKNOWN;
  }
}
