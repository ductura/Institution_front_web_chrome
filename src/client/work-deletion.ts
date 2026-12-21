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
 * `late`: past the restore deadline (410); `unavailable`: nothing is known about the outcome.
 */
export type DeletionActionOutcome = Failed<"ok" | "signedOut" | "denied" | "gone" | "refused" | "late" | "unavailable">;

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
};

async function act(send: () => Promise<{ readonly ok: boolean; readonly status: number }>): Promise<DeletionActionOutcome> {
  try {
    const result = await send();
    return { kind: result.ok ? "ok" : ACTION[result.status] ?? "unavailable" };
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

export const requestDeletion = (documentId: string, reason: string, call: DeletionCall = deletionCall()): Promise<DeletionActionOutcome> =>
  act(() => call("student.work-deletion-request.post", { params: { documentId }, query: undefined, body: { reason } }));
