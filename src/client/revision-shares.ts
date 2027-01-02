import type { createApi } from "./api";

type Api = ReturnType<typeof createApi>;

export type RevisionRecipient = { readonly teacherId: string; readonly name: string };
export type RevisionShare = { readonly shareId: string; readonly teacherId: string; readonly revision: number };
export type RevisionShareSelection = Pick<RevisionShare, "teacherId" | "revision">;

type Failure =
  | { kind: "session-expired" }
  | { kind: "rejected"; code: "not_found" | "invalid" | "conflict" }
  | { kind: "unavailable" };

function failure(status: number, code: string): Failure {
  if (status === 401) return { kind: "session-expired" };
  if (status === 403 || status === 404) return { kind: "rejected", code: "not_found" };
  if (status === 409) return { kind: "rejected", code: "conflict" };
  if (status === 400 || status === 422 || code === "client_rejected") return { kind: "rejected", code: "invalid" };
  return { kind: "unavailable" };
}

export async function readRevisionShares(client: Api, documentId: string): Promise<Failure | {
  kind: "ready"; teachers: readonly RevisionRecipient[]; shares: readonly RevisionShare[];
}> {
  try {
    const result = await client("student.work.revision-shares.get", { params: { documentId }, query: undefined, body: undefined });
    return result.ok ? { kind: "ready", teachers: result.body.teachers, shares: result.body.shares } : failure(result.status, result.code);
  } catch {
    return { kind: "unavailable" };
  }
}

export async function shareRevision(client: Api, documentId: string, selection: RevisionShareSelection): Promise<Failure | { kind: "shared"; share: RevisionShare }> {
  const { revision, teacherId } = selection;
  if (!Number.isSafeInteger(revision) || revision < 1) return { kind: "rejected", code: "invalid" };
  try {
    const result = await client("student.work.revision-shares.post", { params: { documentId }, query: undefined, body: { revision, teacherId, requestKey: crypto.randomUUID() } });
    if (!result.ok) return failure(result.status, result.code);
    const share = result.body;
    return share.revision === revision && share.teacherId === teacherId ? { kind: "shared", share } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function revokeRevisionShare(client: Api, documentId: string, shareId: string): Promise<Failure | { kind: "revoked" }> {
  try {
    const result = await client("student.work.revision-share.delete", { params: { documentId, shareId }, query: undefined, body: undefined });
    return result.ok ? { kind: "revoked" } : failure(result.status, result.code);
  } catch {
    return { kind: "unavailable" };
  }
}
