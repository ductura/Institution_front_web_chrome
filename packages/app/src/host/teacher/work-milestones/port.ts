// The routes the teacher's milestones on one work use, through the shared client (no direct network calls).
import type { createApi } from "@/client/api";

import type { Milestone } from "./model";
import { writeOutcome } from "../../shared/actions/write-outcome";

export type Call = ReturnType<typeof createApi>;

export type MilestonesRead =
  | { readonly kind: "ready"; readonly milestones: readonly Milestone[] }
  /** Not a work of a course assignment (a mentoring work, or one the teacher does not see): no section. */
  | { readonly kind: "none" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export type DueSave =
  | { readonly kind: "saved"; readonly milestone: Milestone }
  | { readonly kind: "signedOut" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "gone" }
  | { readonly kind: "conflict" }
  | { readonly kind: "invalid" }
  /** No sure answer: the change may be on the server. */
  | { readonly kind: "unconfirmed" }
  | { readonly kind: "failed" };

const fail = (status: number): { kind: "signedOut" } | { kind: "none" } | { kind: "unavailable" } =>
  status === 401 ? { kind: "signedOut" } : status === 404 ? { kind: "none" } : { kind: "unavailable" };

/**
 * Reads the work first: only a work of a course assignment has a section ("Međurokovi" of a mentoring work is
 * the mentor card's own list, so it is not shown twice). Then the milestones with this work's deadlines.
 */
export async function readMilestones(call: Call, documentId: string): Promise<MilestonesRead> {
  try {
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!work.ok) return fail(work.status);
    if (work.body.documentId !== documentId) return { kind: "unavailable" };
    const list = await call("work.milestones.get", { params: { documentId }, query: undefined, body: undefined });
    if (!list.ok) return fail(list.status);
    return {
      kind: "ready",
      milestones: list.body.milestones.map((m) => ({ id: m.id, title: m.title, description: m.description, dueAt: m.dueAt })),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** work.milestones.patch; saved only when the answer names the milestone that was sent. */
export async function saveDue(call: Call, documentId: string, milestoneId: string, dueAt: string): Promise<DueSave> {
  try {
    const result = await call("work.milestones.patch", { params: { documentId, milestoneId }, query: undefined, body: { dueAt } });
    if (result.ok) {
      const b = result.body;
      if (b.id.toLowerCase() !== milestoneId.toLowerCase()) return { kind: "unconfirmed" };
      return { kind: "saved", milestone: { id: b.id, title: b.title, description: b.description, dueAt: b.dueAt } };
    }
    if (writeOutcome(result).kind === "unconfirmed") return { kind: "unconfirmed" };
    const s = result.status;
    return s === 401 ? { kind: "signedOut" } : s === 403 ? { kind: "forbidden" } : s === 404 ? { kind: "gone" }
      : s === 409 ? { kind: "conflict" } : s === 422 ? { kind: "invalid" } : { kind: "failed" };
  } catch {
    return { kind: "unconfirmed" };
  }
}
