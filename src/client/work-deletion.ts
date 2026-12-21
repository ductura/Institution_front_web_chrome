/**
 * The student's trash and deletion requests (ARH-D2, D-299).
 *
 * A draft that was never submitted goes to the trash and can come back until `purgeAfter`; a submitted work is only
 * asked for, and the institution decides. Nothing here claims that content is erased: the contract records decisions
 * and dates. Every call goes through createApi, which checks the answer against the contract. Never throws.
 */

import { createApi, type ApiResult, type Input } from "./api";

export type TrashedDraft = { readonly documentId: string; readonly trashedAt: string; readonly purgeAfter: string };
export type DeletionRequest = {
  readonly requestId: string;
  readonly documentId: string;
  readonly reason: string;
  readonly state: "pending" | "approved" | "rejected";
  readonly createdAt: string;
  readonly decidedAt: string | null;
};

type Failed<K extends string> = K extends string ? { readonly kind: K } : never;
export type DeletionReadFailed = "signedOut" | "denied" | "unavailable";
export type TrashOutcome = { readonly kind: "ok"; readonly drafts: readonly TrashedDraft[] } | Failed<DeletionReadFailed>;
export type RequestsOutcome = { readonly kind: "ok"; readonly requests: readonly DeletionRequest[] } | Failed<DeletionReadFailed>;
/**
 * `gone`: not the caller's (404); `refused`: the work is not in a state that allows it (409);
 * `late`: past the restore deadline (410); `invalid`: not accepted, by the server or before it was sent, so nothing
 * changed; `unavailable`: nothing is known about the outcome.
 */
export type DeletionActionOutcome = Failed<"ok" | "signedOut" | "denied" | "gone" | "refused" | "late" | "invalid" | "unavailable">;
/** A request that already waits, or is already approved, is an answer of its own and not a new request. */
export type DeletionAskOutcome = DeletionActionOutcome | Failed<"alreadyPending" | "alreadyApproved">;

/** The contract's limit, in code points. */
export const REASON_MAX = 1000;

type DeletionOperation = "student.trash.get" | "student.deletion-requests.get"
  | "student.work-trash.post" | "student.work-restore.post" | "student.work-deletion-request.post";
/** The part of createApi this file uses; a test hands in its own. */
export type DeletionCall = <Id extends DeletionOperation>(id: Id, input: Input<Id>) => Promise<ApiResult<Id>>;
export const deletionCall = (): DeletionCall => createApi();

const readFailed = (status: number): Failed<DeletionReadFailed> =>
  (status === 401 ? { kind: "signedOut" } : status === 403 ? { kind: "denied" } : { kind: "unavailable" });

const ACTION: Readonly<Record<number, DeletionActionOutcome["kind"]>> = {
  401: "signedOut", 403: "denied", 404: "gone", 409: "refused", 410: "late",
  400: "invalid", 413: "invalid", 415: "invalid", 422: "invalid",
};

type Answer = { readonly ok: true } | { readonly ok: false; readonly status: number; readonly code: string };
/** Status 0 also means a lost connection; only `client_rejected` says that nothing was sent. */
const actionFailed = ({ status, code }: Extract<Answer, { ok: false }>): DeletionActionOutcome =>
  ({ kind: status === 0 && code === "client_rejected" ? "invalid" : ACTION[status] ?? "unavailable" });

async function act(send: () => Promise<Answer>): Promise<DeletionActionOutcome> {
  try {
    const result = await send();
    return result.ok ? { kind: "ok" } : actionFailed(result);
  } catch {
    return { kind: "unavailable" };
  }
}

/** student.trash.get, newest first; a draft past its deadline is still listed. */
export async function readTrash(call: DeletionCall = deletionCall()): Promise<TrashOutcome> {
  try {
    const result = await call("student.trash.get", { params: undefined, query: undefined, body: undefined });
    return result.ok ? { kind: "ok", drafts: result.body.drafts } : readFailed(result.status);
  } catch {
    return { kind: "unavailable" };
  }
}

/** student.deletion-requests.get, newest first. */
export async function readDeletionRequests(call: DeletionCall = deletionCall()): Promise<RequestsOutcome> {
  try {
    const result = await call("student.deletion-requests.get", { params: undefined, query: undefined, body: undefined });
    return result.ok ? { kind: "ok", requests: result.body.requests } : readFailed(result.status);
  } catch {
    return { kind: "unavailable" };
  }
}

export const trashDraft = (documentId: string, call: DeletionCall = deletionCall()): Promise<DeletionActionOutcome> =>
  act(() => call("student.work-trash.post", { params: { documentId }, query: undefined, body: {} }));

export const restoreDraft = (documentId: string, call: DeletionCall = deletionCall()): Promise<DeletionActionOutcome> =>
  act(() => call("student.work-restore.post", { params: { documentId }, query: undefined, body: {} }));

const ASKED = { requested: "ok", already_pending: "alreadyPending", already_approved: "alreadyApproved" } as const;

export async function requestDeletion(documentId: string, reason: string, call: DeletionCall = deletionCall()): Promise<DeletionAskOutcome> {
  try {
    const result = await call("student.work-deletion-request.post", { params: { documentId }, query: undefined, body: { reason } });
    return result.ok ? { kind: ASKED[result.body.outcome] } : actionFailed(result);
  } catch {
    return { kind: "unavailable" };
  }
}
