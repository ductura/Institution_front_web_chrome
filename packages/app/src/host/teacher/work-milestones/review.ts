// FUN-ETAPE-PREDAJA-WEB etape-kolegija-predaja-odobrenje-web: the course teacher's review of one milestone of one work,
// through the shared client only: work.milestone-states.get (state), work.milestones.approve.post and
// work.milestones.request-revision.post. A write counts as done only when the answer names the milestone that was
// sent in the state the action asks for (B-6); anything else is "unknown" (read again) and the screen keeps what it had.
import type { createApi } from "@/client/api";

type Call = ReturnType<typeof createApi>;

export type StageState = "not_submitted" | "submitted" | "revision_requested" | "approved";
export type StageEntry = {
  readonly id: string;
  readonly state: StageState;
  /** The version of the submitted stage; null when the stage is not submitted or the server named none. */
  readonly submittedRevisionId: number | null;
  readonly submittedAt: string | null;
  readonly revisionComment: string | null;
  readonly revisionDueAt: string | null;
  readonly approvedAt: string | null;
  readonly approvalMessage: string | null;
};
export type StatesRead =
  | { readonly kind: "ready"; readonly states: ReadonlyMap<string, StageEntry> }
  | { readonly kind: "signedOut" }
  /** The states are an addition to the list: when they cannot be read the list stays, without state and buttons. */
  | { readonly kind: "unavailable" };

export type ReviewResult =
  | { readonly kind: "saved"; readonly entry: StageEntry }
  | { readonly kind: "signedOut" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "gone" }
  /** 409: the state changed meanwhile (taken back, submitted again, another review): the states are read again. */
  | { readonly kind: "conflict" }
  | { readonly kind: "invalid" }
  /** A transport failure, 408/5xx or an answer that does not name the milestone: the write may be recorded, so the states are read again. */
  | { readonly kind: "unknown" };

type Body = { readonly id: string } & Record<string, unknown>;

export function entryOf(b: Body): StageEntry {
  const text = (v: unknown): string | null => (typeof v === "string" ? v : null);
  return {
    id: b.id, state: b.state as StageState,
    submittedRevisionId: typeof b.submittedRevisionId === "number" ? b.submittedRevisionId : null, submittedAt: text(b.submittedAt), revisionComment: text(b.revisionComment),
    revisionDueAt: text(b.revisionDueAt), approvedAt: text(b.approvedAt), approvalMessage: text(b.approvalMessage),
  };
}

export async function readStates(call: Call, documentId: string): Promise<StatesRead> {
  try {
    const r = await call("work.milestone-states.get", { params: { documentId }, query: undefined, body: undefined });
    if (!r.ok) return r.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    return { kind: "ready", states: new Map(r.body.milestones.map((m) => [m.id.toLowerCase(), entryOf(m)] as const)) };
  } catch {
    return { kind: "unavailable" };
  }
}

function settle(result: { ok: true; body: Body } | { ok: false; status: number }, milestoneId: string, expected: StageState): ReviewResult {
  if (result.ok) {
    const entry = entryOf(result.body);
    return entry.id.toLowerCase() === milestoneId.toLowerCase() && entry.state === expected ? { kind: "saved", entry } : { kind: "unknown" };
  }
  const s = result.status;
  return s === 401 ? { kind: "signedOut" } : s === 403 ? { kind: "forbidden" } : s === 404 ? { kind: "gone" }
    : s === 409 ? { kind: "conflict" } : s === 422 ? { kind: "invalid" } : { kind: "unknown" };
}

/** The version the teacher had on the screen: a review of any other version is refused (409). Omitted only when the state named none. */
const forVersion = (revisionId: number | null) => (revisionId === null ? {} : { expectedSubmittedRevisionId: revisionId });

export async function approveStage(call: Call, documentId: string, milestoneId: string, shownRevisionId: number | null, message?: string): Promise<ReviewResult> {
  try {
    const body = { ...(message === undefined || message.trim() === "" ? {} : { message: message.trim() }), ...forVersion(shownRevisionId) };
    return settle(await call("work.milestones.approve.post", { params: { documentId, milestoneId }, query: undefined, body }), milestoneId, "approved");
  } catch {
    return { kind: "unknown" };
  }
}

export async function requestStageRevision(call: Call, documentId: string, milestoneId: string, shownRevisionId: number | null, comment: string, revisionDueAt: string): Promise<ReviewResult> {
  try {
    const body = { comment: comment.trim(), revisionDueAt, ...forVersion(shownRevisionId) };
    return settle(await call("work.milestones.request-revision.post", { params: { documentId, milestoneId }, query: undefined, body }), milestoneId, "revision_requested");
  } catch {
    return { kind: "unknown" };
  }
}
