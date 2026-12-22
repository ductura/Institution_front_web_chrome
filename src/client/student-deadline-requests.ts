/**
 * The student's own requests for a longer deadline or a late submission (NF-S-PRODULJ-WEB).
 *
 * ARH-E1: a request for a longer deadline goes through student.extension-requests.get and
 * student.extension-request.post, so the reason from the closed list (N-13) reaches the server. The extension
 * contract has no late submission and no withdrawal, so those alone stay on student.deadline-requests.get,
 * student.deadline-request.post (kind late_exception) and student.deadline-request.delete. A filing or a withdrawal is
 * "poslano" / "povuceno" only when the answer names a request in the state asked for (B-6); anything else the
 * page does not understand is "nepoznato", never a success. A request carries no mark of suspicion or penalty
 * (PRODUCT section 5): only what the student wrote and what the teacher answered.
 */

import type { createApi } from "./api";
import type { Read } from "./submission";

type Api = ReturnType<typeof createApi>;

export type StudentRequestKind = "extension" | "late_exception";
export type StudentRequestState = "pending" | "approved" | "declined" | "withdrawn";

/** The reasons a request for a longer deadline names (N-13, the same closed list as the teacher's approval). */
export const EXTENSION_REASONS = ["justified", "technical", "agreement"] as const;
export type ExtensionReason = (typeof EXTENSION_REASONS)[number];

export type StudentDeadlineRequest = {
  readonly id: string;
  readonly kind: StudentRequestKind;
  readonly proposedAt: string;
  /** What the student wrote (the extension contract's note). */
  readonly reason: string;
  /** Only on a request for a longer deadline; null on one filed before the closed list. */
  readonly reasonId?: ExtensionReason | null;
  readonly state: StudentRequestState;
  readonly response: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
};

export type RequestDraft = {
  readonly kind: StudentRequestKind;
  readonly proposedAt: string;
  readonly reason: string;
  /** Required for kind extension, one of EXTENSION_REASONS; not sent for a late submission. */
  readonly reasonId?: string;
};

export type FileOutcome =
  | { readonly kind: "poslano"; readonly request: StudentDeadlineRequest }
  | { readonly kind: "session-expired" }
  /** not_open: the deadline has passed (or there is none), so a longer one can no longer be asked. */
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" | "already_open" | "not_open" }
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

/** The extension contract's body, or null when it cannot be sent as typed (also without a reason from the list). */
export function extensionBody(draft: RequestDraft): { reasonId: ExtensionReason; note: string; proposedAt: string } | null {
  const body = requestBody(draft);
  if (body === null || body.kind !== "extension") return null;
  if (!(EXTENSION_REASONS as readonly string[]).includes(draft.reasonId ?? "")) return null;
  return { reasonId: draft.reasonId as ExtensionReason, note: body.reason, proposedAt: body.proposedAt };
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

/** student.deadline-requests.get (all kinds; the page reads late submissions from it); never an empty list on failure. */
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

type ExtensionItem = {
  readonly id: string; readonly reasonId: ExtensionReason | null; readonly note: string; readonly proposedAt: string;
  readonly state: StudentRequestState; readonly response: string | null; readonly createdAt: string; readonly decidedAt: string | null;
};

/** One request of the extension contract in the page's shape: the kind is extension, the note is what the student wrote. */
function fromExtension(r: ExtensionItem): StudentDeadlineRequest {
  return {
    id: r.id, kind: "extension", proposedAt: r.proposedAt, reason: r.note, reasonId: r.reasonId, state: r.state,
    response: r.response, createdAt: r.createdAt, decidedAt: r.decidedAt,
  };
}

/** student.extension-requests.get: the student's requests for a longer deadline; a failed read is never an empty list. */
export async function readStudentExtensionRequests(
  client: Api, assignmentId: string,
): Promise<Read<{ kind: "ready"; requests: readonly StudentDeadlineRequest[] }>> {
  try {
    const result = await client("student.extension-requests.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      return UNKNOWN;
    }
    const ids = result.body.requests.map((r) => r.id);
    if (new Set(ids).size !== ids.length) return UNKNOWN;
    return { kind: "ready", requests: result.body.requests.map(fromExtension) };
  } catch {
    return UNKNOWN;
  }
}

/** The page's read of one kind: the extension contract for a longer deadline, the old list for a late submission. */
export function readRequestsOf(client: Api, assignmentId: string, kind: StudentRequestKind) {
  return kind === "extension" ? readStudentExtensionRequests(client, assignmentId) : readStudentRequests(client, assignmentId);
}

/** student.extension-request.post: a success only when the answer is a pending request of the date and reason sent (B-6). */
async function fileExtensionRequest(client: Api, assignmentId: string, draft: RequestDraft): Promise<FileOutcome> {
  const body = extensionBody(draft);
  if (body === null) return { kind: "greska", code: "invalid" };
  try {
    const result = await client("student.extension-request.post", { params: { assignmentId }, query: undefined, body });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      if (result.status === 409) return { kind: "greska", code: result.code === "not_open" ? "not_open" : "already_open" };
      if (result.code === "client_rejected" || result.status === 400 || result.status === 413 || result.status === 415 || result.status === 422) {
        return { kind: "greska", code: "invalid" };
      }
      return UNKNOWN;
    }
    const { request } = result.body;
    if (request.state !== "pending" || request.proposedAt !== body.proposedAt || request.reasonId !== body.reasonId) return UNKNOWN;
    return { kind: "poslano", request: fromExtension(request) };
  } catch {
    return UNKNOWN;
  }
}

/**
 * A filing: kind extension through student.extension-request.post, a late submission through
 * student.deadline-request.post. A success only when the answer is a pending request of the kind and date sent (B-6).
 */
export async function fileDeadlineRequest(client: Api, assignmentId: string, draft: RequestDraft): Promise<FileOutcome> {
  if (draft.kind === "extension") return fileExtensionRequest(client, assignmentId, draft);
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
