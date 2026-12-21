/**
 * The student's own requests for a longer deadline or a late submission (NF-S-PRODULJ-WEB).
 *
 * ARH-E1: both kinds go through the extension contract. The list is student.extension-requests-second.get, a filing
 * student.extension-request.post (with its kind, the reason from the closed list N-13 and a request key, so a repeated
 * send of the same data makes no second request) and a withdrawal student.extension-request.delete. A filing or a
 * withdrawal is "poslano" / "povuceno" only when the answer names a request in the state asked for (B-6); anything
 * else the page does not understand is "nepoznato", never a success. A request carries no mark of suspicion or
 * penalty (PRODUCT section 5): only what the student wrote and what the teacher answered.
 */

import type { createApi } from "./api";
import type { Read } from "./submission";

type Api = ReturnType<typeof createApi>;

export type StudentRequestKind = "extension" | "late_exception";
export type StudentRequestState = "pending" | "approved" | "declined" | "withdrawn";

/** The reasons a request names (N-13, the same closed list as the teacher's approval). */
export const EXTENSION_REASONS = ["justified", "technical", "agreement"] as const;
export type ExtensionReason = (typeof EXTENSION_REASONS)[number];

export type StudentDeadlineRequest = {
  readonly id: string;
  readonly kind: StudentRequestKind;
  readonly proposedAt: string;
  /** What the student wrote (the contract's note). */
  readonly reason: string;
  /** Null on a request filed before the closed list. */
  readonly reasonId: ExtensionReason | null;
  readonly state: StudentRequestState;
  readonly response: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
};

export type RequestDraft = {
  readonly kind: StudentRequestKind;
  readonly proposedAt: string;
  readonly reason: string;
  /** One of EXTENSION_REASONS, for both kinds. */
  readonly reasonId: string;
  /** A UUID of this filing: the same one when the same data is sent again, a new one when the data change. */
  readonly requestKey: string;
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const REASON_MAX = 500;

type RequestBody = {
  kind: StudentRequestKind; reasonId: ExtensionReason; note: string; proposedAt: string; requestKey: string;
};

/** The body sent, or null when it cannot be sent as typed (no text or too long, control characters, a bad date, no reason from the list). */
export function requestBody(draft: RequestDraft): RequestBody | null {
  const note = draft.reason.trim();
  if (note === "" || note.length > REASON_MAX || CONTROL.test(note)) return null;
  if (!ISO.test(draft.proposedAt) || Number.isNaN(Date.parse(draft.proposedAt))) return null;
  if (draft.kind !== "extension" && draft.kind !== "late_exception") return null;
  if (!(EXTENSION_REASONS as readonly string[]).includes(draft.reasonId)) return null;
  if (!UUID.test(draft.requestKey)) return null;
  return {
    kind: draft.kind, reasonId: draft.reasonId as ExtensionReason, note, proposedAt: draft.proposedAt, requestKey: draft.requestKey,
  };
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

type ContractItem = Omit<StudentDeadlineRequest, "reason"> & { readonly note: string };

/** One request of the contract in the page's shape: the note is what the student wrote. */
function fromContract(r: ContractItem): StudentDeadlineRequest {
  return {
    id: r.id, kind: r.kind, proposedAt: r.proposedAt, reason: r.note, reasonId: r.reasonId, state: r.state,
    response: r.response, createdAt: r.createdAt, decidedAt: r.decidedAt,
  };
}

/** student.extension-requests-second.get: the student's requests of both kinds; a failed read is never an empty list. */
export async function readStudentRequests(
  client: Api, assignmentId: string,
): Promise<Read<{ kind: "ready"; requests: readonly StudentDeadlineRequest[] }>> {
  try {
    const result = await client("student.extension-requests-second.get", { params: { assignmentId }, query: undefined, body: undefined });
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

/** student.extension-request.post: a success only when the answer is a pending request of the data sent (B-6). */
export async function fileDeadlineRequest(client: Api, assignmentId: string, draft: RequestDraft): Promise<FileOutcome> {
  const body = requestBody(draft);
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
    if (request.state !== "pending" || request.kind !== body.kind || request.proposedAt !== body.proposedAt || request.reasonId !== body.reasonId) return UNKNOWN;
    return { kind: "poslano", request: fromContract({ ...request, kind: request.kind }) };
  } catch {
    return UNKNOWN;
  }
}

/** student.extension-request.delete: a success only when the answer is this request, withdrawn (B-6). */
export async function withdrawDeadlineRequest(client: Api, assignmentId: string, requestId: string): Promise<WithdrawOutcome> {
  try {
    const result = await client("student.extension-request.delete", { params: { assignmentId, requestId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401) return { kind: "session-expired" };
      if (result.status === 404) return { kind: "greska", code: "not_found" };
      if (result.status === 409) return { kind: "greska", code: "already_decided" };
      return UNKNOWN;
    }
    const { request } = result.body;
    if (request.id !== requestId || request.state !== "withdrawn") return UNKNOWN;
    return { kind: "povuceno", request: fromContract(request) };
  } catch {
    return UNKNOWN;
  }
}
